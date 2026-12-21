import fs from "node:fs"
import path from "node:path"

import {
  toPosixPath,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"
import {
  isAstNode,
  mdxFilePathToDocRoute,
  parseMdxDocumentWithHeadings,
  readJsxStringAttr,
  type AstNode,
  type ParsedMdxDocument,
} from "./mdx-links"
import { JS_IDENTIFIER_RE } from "./mdx-reference-contracts"
import {
  buildCanonicalPublicExportMap,
  type CanonicalExportTarget,
  type CanonicalPublicExportsSnapshot,
  type CreateTsProgramFn,
} from "./mdx-reference-coverage"

export type { CanonicalExportTarget, CanonicalPublicExportsSnapshot }

export type CrossLinkDiagnostic =
  | {
      readonly kind: "unlinked-export-mention"
      readonly docPath: string
      readonly line: number
      readonly symbol: string
      readonly rawCode: string
      readonly expectedHref: string
      readonly message: string
    }
  | {
      readonly kind: "wrong-export-link-target"
      readonly docPath: string
      readonly line: number
      readonly symbol: string
      readonly rawCode: string
      readonly foundHref: string
      readonly expectedHref: string
      readonly message: string
    }
  | {
      readonly kind: "missing-learn-backlink"
      readonly docPath: string
      readonly line: number
      readonly entryName: string
      readonly foundLinks: readonly string[]
      readonly message: string
    }
  | {
      readonly kind: "broken-learn-backlink-anchor"
      readonly docPath: string
      readonly line: number
      readonly entryName: string
      readonly foundHref: string
      readonly message: string
    }
  | {
      readonly kind: "missing-reference-doc"
      readonly docPath: string
      readonly message: string
    }
  | {
      readonly kind: "missing-reference-entry"
      readonly docPath: string
      readonly entryName: string
      readonly message: string
    }

export type CrossLinkDiagnosticKind = CrossLinkDiagnostic["kind"]

export interface ValidateCrossLinksOptions {
  readonly rootDir: string
  readonly mdxOverrides?: ReadonlyMap<string, string> | undefined
  readonly createProgram?: CreateTsProgramFn | undefined
  readonly canonicalExports?: CanonicalPublicExportsSnapshot | undefined
  readonly parsedMdxCache?: Map<string, ParsedMdxDocument> | undefined
}

export interface CrossLinkDirectionACounts {
  readonly quickStartFiles: number
  readonly learnFiles: number
  readonly guideFiles: number
  readonly quickStartMentions: number
  readonly learnMentions: number
  readonly guideMentions: number
  readonly totalLinkedMentions: number
}

export interface CrossLinkDirectionBCounts {
  readonly componentEntriesChecked: number
  readonly hookEntriesChecked: number
  readonly styleEntriesChecked: number
  readonly totalEntriesWithLearnBacklinks: number
}

export interface CrossLinkValidationResult {
  readonly canonicalExports: CanonicalPublicExportsSnapshot
  readonly directionA: CrossLinkDirectionACounts
  readonly directionB: CrossLinkDirectionBCounts
  readonly diagnostics: readonly CrossLinkDiagnostic[]
  readonly formattedErrors: readonly string[]
}

const DIRECTION_A_PREFIXES = [
  "docs/quick-start/",
  "docs/learn/",
  "docs/guides/",
] as const

const JSX_TAG_RE = /^<([A-Z][A-Za-z0-9_$]*)(?:<[^<>]*>)?(?:\s[\s\S]*?)?\s*\/?>$/
const CALL_EXPR_RE = /^([A-Za-z_$][A-Za-z0-9_$]*)(?:<[^<>]*>)?\([\s\S]*\)$/
const GENERIC_REF_RE = /^([A-Za-z_$][A-Za-z0-9_$]*)<[^<>]+>$/
const LEARN_CONCEPT_LINK_RE = /^(\/docs\/learn\/[a-z0-9-]+)#([^#\s]+)$/

interface HeadingEntry {
  readonly depth: number
  readonly line: number
  readonly slug: string
  readonly inlineCodeOnly: string | null
}

interface PositionedLink {
  readonly url: string
  readonly line: number
}

function safeDecodeFragment(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export function extractExportMentionSymbol(
  rawCode: string,
  exportMap: ReadonlyMap<string, CanonicalExportTarget>,
): CanonicalExportTarget | null {
  const trimmed = rawCode.trim()
  if (trimmed.length === 0) {
    return null
  }

  if (JS_IDENTIFIER_RE.test(trimmed)) {
    return exportMap.get(trimmed) ?? null
  }

  const jsxMatch = JSX_TAG_RE.exec(trimmed)
  if (jsxMatch?.[1] !== undefined) {
    return exportMap.get(jsxMatch[1]) ?? null
  }

  const callMatch = CALL_EXPR_RE.exec(trimmed)
  if (callMatch?.[1] !== undefined) {
    return exportMap.get(callMatch[1]) ?? null
  }

  const genericMatch = GENERIC_REF_RE.exec(trimmed)
  if (genericMatch?.[1] !== undefined) {
    return exportMap.get(genericMatch[1]) ?? null
  }

  return null
}

export function parseLearnConceptLink(
  rawUrl: string,
): { readonly route: string; readonly anchor: string } | null {
  const match = LEARN_CONCEPT_LINK_RE.exec(rawUrl.trim())
  if (!match?.[1] || !match[2]) {
    return null
  }
  return {
    route: match[1],
    anchor: safeDecodeFragment(match[2]),
  }
}

function formatDiagnostic(diag: CrossLinkDiagnostic): string {
  const loc = "line" in diag ? `${diag.docPath}:${diag.line}` : diag.docPath
  return `[${diag.kind}] ${loc}: ${diag.message}`
}

function loadMdxContent(
  rootDir: string,
  docPath: string,
  mdxOverrides?: ReadonlyMap<string, string>,
): string | null {
  const override = mdxOverrides?.get(docPath)
  if (override !== undefined) {
    return override
  }
  const absPath = path.join(rootDir, docPath)
  if (!fs.existsSync(absPath)) {
    return null
  }
  return fs.readFileSync(absPath, "utf8")
}

function discoverDirectionAFiles(
  rootDir: string,
  mdxOverrides?: ReadonlyMap<string, string>,
): string[] {
  const files = new Set<string>()
  for (const prefix of DIRECTION_A_PREFIXES) {
    const dirAbs = path.join(rootDir, prefix)
    if (!fs.existsSync(dirAbs)) {
      continue
    }
    for (const absPath of walkFiles(dirAbs)) {
      if (absPath.endsWith(".mdx")) {
        files.add(toPosixPath(path.relative(rootDir, absPath)))
      }
    }
  }
  if (mdxOverrides) {
    for (const relPath of mdxOverrides.keys()) {
      if (
        relPath.endsWith(".mdx") &&
        DIRECTION_A_PREFIXES.some((prefix) => relPath.startsWith(prefix))
      ) {
        files.add(relPath)
      }
    }
  }
  return [...files].sort((a, b) => a.localeCompare(b, "en"))
}

function collectLinkDefinitions(tree: AstNode): Map<string, string> {
  const definitions = new Map<string, string>()
  const visit = (node: AstNode) => {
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
          visit(child)
        }
      }
    }
  }
  visit(tree)
  return definitions
}

function resolveLinkUrlOnNode(
  node: AstNode,
  definitions: ReadonlyMap<string, string>,
): string | null {
  if (node.type === "link" && typeof node.url === "string") {
    return node.url.trim()
  }
  if (node.type === "linkReference" && typeof node.identifier === "string") {
    return definitions.get(node.identifier.toLowerCase())?.trim() ?? null
  }
  if (
    (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
    node.name === "a"
  ) {
    return readJsxStringAttr(node, "href")?.trim() ?? null
  }
  return null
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

function parseMdxCached(
  content: string,
  cache?: Map<string, ParsedMdxDocument>,
): ParsedMdxDocument {
  if (!cache) {
    return parseMdxDocumentWithHeadings(content)
  }
  const existing = cache.get(content)
  if (existing !== undefined) {
    return existing
  }
  const parsed = parseMdxDocumentWithHeadings(content)
  cache.set(content, parsed)
  return parsed
}

function extractHeadingsAndBodyLinks(
  content: string,
  parsedMdxCache?: Map<string, ParsedMdxDocument>,
): {
  readonly headings: readonly HeadingEntry[]
  readonly links: readonly PositionedLink[]
} {
  const { tree, lineOffset } = parseMdxCached(content, parsedMdxCache)
  const definitions = collectLinkDefinitions(tree)
  const headings: HeadingEntry[] = []
  const links: PositionedLink[] = []

  const visit = (node: AstNode) => {
    const startLine = (node.position?.start?.line ?? 1) + lineOffset

    if (node.type === "code") {
      return
    }
    if (node.type === "heading" && typeof node.depth === "number") {
      const slugVal = node.data?.hProperties?.id
      headings.push({
        depth: node.depth,
        line: startLine,
        slug: typeof slugVal === "string" ? slugVal : "",
        inlineCodeOnly: extractPureInlineCode(node),
      })
      return
    }

    const linkUrl = resolveLinkUrlOnNode(node, definitions)
    if (linkUrl !== null) {
      links.push({ url: linkUrl, line: startLine })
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

  return { headings, links }
}

function computeNextBoundaryLine(
  headings: readonly HeadingEntry[],
  index: number,
): number {
  const depth = headings[index]!.depth
  for (let j = index + 1; j < headings.length; j += 1) {
    const candidate = headings[j]!
    if (candidate.depth <= depth) {
      return candidate.line
    }
  }
  return Number.POSITIVE_INFINITY
}

function validateSectionLearnBacklink(options: {
  readonly docPath: string
  readonly entryName: string
  readonly headingLine: number
  readonly nextBoundaryLine: number
  readonly links: readonly PositionedLink[]
  readonly learnHeadingsByRoute: ReadonlyMap<string, ReadonlySet<string>>
  readonly diagnostics: CrossLinkDiagnostic[]
}): boolean {
  const {
    docPath,
    entryName,
    headingLine,
    nextBoundaryLine,
    links,
    learnHeadingsByRoute,
    diagnostics,
  } = options

  const sectionLinks = links.filter(
    (link) => link.line > headingLine && link.line < nextBoundaryLine,
  )
  const learnLinks = sectionLinks
    .map((link) => ({
      link,
      parsed: parseLearnConceptLink(link.url),
    }))
    .filter(
      (
        entry,
      ): entry is {
        readonly link: PositionedLink
        readonly parsed: { readonly route: string; readonly anchor: string }
      } => entry.parsed !== null,
    )

  if (learnLinks.length === 0) {
    const foundLinks = sectionLinks.map((entry) => entry.url)
    const detail =
      foundLinks.length > 0
        ? ` Found only non-concept links: ${foundLinks.join(", ")}.`
        : " Found no links in section body."
    diagnostics.push({
      kind: "missing-learn-backlink",
      docPath,
      line: headingLine,
      entryName,
      foundLinks,
      message: `Reference entry \`${entryName}\` in "${docPath}" must include at least one link to a Learn concept heading (/docs/learn/<chapter>#<anchor>).${detail}`,
    })
    return false
  }

  let hasLiveLearnBacklink = false
  for (const { link, parsed } of learnLinks) {
    const chapterSlugs = learnHeadingsByRoute.get(parsed.route)
    if (!chapterSlugs?.has(parsed.anchor)) {
      diagnostics.push({
        kind: "broken-learn-backlink-anchor",
        docPath,
        line: link.line,
        entryName,
        foundHref: link.url,
        message: `Reference entry \`${entryName}\` in "${docPath}" links to "${link.url}", but "${parsed.route}" has no live heading "#${parsed.anchor}".`,
      })
    } else {
      hasLiveLearnBacklink = true
    }
  }

  return hasLiveLearnBacklink
}

export function validateCrossLinks(
  options: ValidateCrossLinksOptions,
): CrossLinkValidationResult {
  const { rootDir, mdxOverrides, createProgram, parsedMdxCache } = options
  const canonicalExports =
    options.canonicalExports ??
    buildCanonicalPublicExportMap({
      rootDir,
      mdxOverrides,
      createProgram,
    })

  const diagnostics: CrossLinkDiagnostic[] = []
  const learnHeadingsByRoute = new Map<string, ReadonlySet<string>>()

  // Direction A: Export mentions in Quick Starts, Learn, and Guides -> Reference
  const directionAFiles = discoverDirectionAFiles(rootDir, mdxOverrides)
  let quickStartFiles = 0
  let learnFiles = 0
  let guideFiles = 0
  let quickStartMentions = 0
  let learnMentions = 0
  let guideMentions = 0

  for (const docPath of directionAFiles) {
    const content = loadMdxContent(rootDir, docPath, mdxOverrides)
    if (content === null) {
      continue
    }

    const bucket = docPath.startsWith("docs/quick-start/")
      ? "quick-start"
      : docPath.startsWith("docs/learn/")
        ? "learn"
        : "guides"
    if (bucket === "quick-start") {
      quickStartFiles += 1
    } else if (bucket === "learn") {
      learnFiles += 1
    } else {
      guideFiles += 1
    }

    const { tree, lineOffset, headingSlugs } = parseMdxCached(
      content,
      parsedMdxCache,
    )
    if (bucket === "learn") {
      learnHeadingsByRoute.set(mdxFilePathToDocRoute(docPath), headingSlugs)
    }

    const definitions = collectLinkDefinitions(tree)

    const visit = (node: AstNode, activeLinkUrl: string | null) => {
      if (node.type === "code" || node.type === "heading") {
        return
      }

      if (node.type === "inlineCode" && typeof node.value === "string") {
        const target = extractExportMentionSymbol(
          node.value,
          canonicalExports.exportMap,
        )
        if (target !== null) {
          const line = (node.position?.start?.line ?? 1) + lineOffset
          if (activeLinkUrl === null) {
            diagnostics.push({
              kind: "unlinked-export-mention",
              docPath,
              line,
              symbol: target.exportName,
              rawCode: node.value,
              expectedHref: target.href,
              message: `Unlinked public export mention \`${node.value}\` in "${docPath}". Link it to "${target.href}".`,
            })
          } else if (activeLinkUrl !== target.href) {
            diagnostics.push({
              kind: "wrong-export-link-target",
              docPath,
              line,
              symbol: target.exportName,
              rawCode: node.value,
              foundHref: activeLinkUrl,
              expectedHref: target.href,
              message: `Public export mention \`${node.value}\` in "${docPath}" links to "${activeLinkUrl}" instead of its canonical Reference anchor "${target.href}".`,
            })
          } else if (bucket === "quick-start") {
            quickStartMentions += 1
          } else if (bucket === "learn") {
            learnMentions += 1
          } else {
            guideMentions += 1
          }
        }
        return
      }

      const ownLinkUrl = resolveLinkUrlOnNode(node, definitions)
      const nextLinkUrl = ownLinkUrl ?? activeLinkUrl

      if (Array.isArray(node.children)) {
        for (const child of node.children) {
          if (isAstNode(child)) {
            visit(child, nextLinkUrl)
          }
        }
      }
    }
    visit(tree, null)
  }

  // Direction B: Reference entries (28 components + hooks + styles) -> Learn concept headings
  let componentEntriesChecked = 0
  let hookEntriesChecked = 0
  let styleEntriesChecked = 0
  let totalEntriesWithLearnBacklinks = 0

  const sortedRefDocs = [...canonicalExports.expectedByDoc.entries()].sort(
    ([a], [b]) => a.localeCompare(b, "en"),
  )

  for (const [docPath, expectedSymbols] of sortedRefDocs) {
    const content = loadMdxContent(rootDir, docPath, mdxOverrides)
    if (content === null) {
      diagnostics.push({
        kind: "missing-reference-doc",
        docPath,
        message: `Missing Reference MDX page "${docPath}".`,
      })
      continue
    }

    const { headings, links } = extractHeadingsAndBodyLinks(
      content,
      parsedMdxCache,
    )
    const symbolSections = new Map<
      string,
      { readonly line: number; readonly nextBoundaryLine: number }
    >()
    for (let i = 0; i < headings.length; i += 1) {
      const heading = headings[i]!
      if (
        (heading.depth === 3 || heading.depth === 4) &&
        heading.inlineCodeOnly !== null &&
        JS_IDENTIFIER_RE.test(heading.inlineCodeOnly) &&
        !symbolSections.has(heading.inlineCodeOnly)
      ) {
        symbolSections.set(heading.inlineCodeOnly, {
          line: heading.line,
          nextBoundaryLine: computeNextBoundaryLine(headings, i),
        })
      }
    }

    const isHooksDoc = docPath === canonicalExports.hooksDocPath
    for (const exportName of [...expectedSymbols.keys()].sort((a, b) =>
      a.localeCompare(b, "en"),
    )) {
      if (isHooksDoc) {
        hookEntriesChecked += 1
      } else {
        componentEntriesChecked += 1
      }

      const section = symbolSections.get(exportName)
      if (!section) {
        diagnostics.push({
          kind: "missing-reference-entry",
          docPath,
          entryName: exportName,
          message: `Missing Reference entry heading \`### \`${exportName}\`\` in "${docPath}".`,
        })
        continue
      }

      if (
        validateSectionLearnBacklink({
          docPath,
          entryName: exportName,
          headingLine: section.line,
          nextBoundaryLine: section.nextBoundaryLine,
          links,
          learnHeadingsByRoute,
          diagnostics,
        })
      ) {
        totalEntriesWithLearnBacklinks += 1
      }
    }
  }

  // Styles Reference entries (#adaptive-overlay-css and #patterns)
  const stylesContent = loadMdxContent(
    rootDir,
    canonicalExports.stylesDocPath,
    mdxOverrides,
  )
  if (stylesContent === null) {
    diagnostics.push({
      kind: "missing-reference-doc",
      docPath: canonicalExports.stylesDocPath,
      message: `Missing Styles Reference MDX page "${canonicalExports.stylesDocPath}".`,
    })
  } else {
    const { headings, links } = extractHeadingsAndBodyLinks(
      stylesContent,
      parsedMdxCache,
    )
    for (const styleName of canonicalExports.styleNames) {
      styleEntriesChecked += 1
      const headingIdx = headings.findIndex(
        (heading) =>
          heading.depth === 2 && heading.inlineCodeOnly === styleName,
      )
      if (headingIdx < 0) {
        diagnostics.push({
          kind: "missing-reference-entry",
          docPath: canonicalExports.stylesDocPath,
          entryName: styleName,
          message: `Missing Styles Reference heading \`## \`${styleName}\`\` in "${canonicalExports.stylesDocPath}".`,
        })
        continue
      }
      const heading = headings[headingIdx]!
      if (
        validateSectionLearnBacklink({
          docPath: canonicalExports.stylesDocPath,
          entryName: styleName,
          headingLine: heading.line,
          nextBoundaryLine: computeNextBoundaryLine(headings, headingIdx),
          links,
          learnHeadingsByRoute,
          diagnostics,
        })
      ) {
        totalEntriesWithLearnBacklinks += 1
      }
    }
  }

  return {
    canonicalExports,
    directionA: {
      quickStartFiles,
      learnFiles,
      guideFiles,
      quickStartMentions,
      learnMentions,
      guideMentions,
      totalLinkedMentions: quickStartMentions + learnMentions + guideMentions,
    },
    directionB: {
      componentEntriesChecked,
      hookEntriesChecked,
      styleEntriesChecked,
      totalEntriesWithLearnBacklinks,
    },
    diagnostics,
    formattedErrors: diagnostics.map(formatDiagnostic),
  }
}
