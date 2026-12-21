import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

import {
  deriveDefaultExpectedInventory,
  deriveExpectedPublicRoutes,
  RECIPE_DETAIL_ROUTES,
} from "../../../../apps/docs/scripts/lib/expected-routes.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

export interface AstPositionPoint {
  readonly line?: number | undefined
}

export interface AstNodeData {
  readonly hProperties?: Readonly<Record<string, unknown>> | undefined
}

export interface AstNode {
  readonly type: string
  readonly depth?: number | undefined
  readonly value?: unknown
  readonly url?: unknown
  readonly identifier?: unknown
  readonly name?: unknown
  readonly attributes?: readonly unknown[] | undefined
  readonly children?: readonly unknown[] | undefined
  readonly data?: AstNodeData | undefined
  readonly position?:
    { readonly start?: AstPositionPoint | undefined } | undefined
}

interface TocEntry {
  readonly url?: unknown
}

interface HeadingVFile {
  readonly data: {
    toc?: readonly TocEntry[] | undefined
  }
}

interface RemarkProcessor {
  use(plugin: unknown): RemarkProcessor
  parse(input: string): AstNode
  runSync(tree: AstNode, file: HeadingVFile): AstNode
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export function isAstNode(value: unknown): value is AstNode {
  return isObjectRecord(value) && typeof value.type === "string"
}

function isRemarkFactory(value: unknown): value is () => RemarkProcessor {
  return typeof value === "function"
}

function unwrapDefaultExport(mod: unknown): unknown {
  if (isObjectRecord(mod) && "default" in mod && mod.default !== undefined) {
    return mod.default
  }
  return mod
}

interface LoadedMdxProcessors {
  readonly mdx: RemarkProcessor
  readonly markdown: RemarkProcessor
}

function createFumadocsHeadingProcessors(): LoadedMdxProcessors {
  const docsRequire = createRequire(
    path.join(ROOT_DIR, "apps", "docs", "package.json"),
  )
  const fcPkgPath = docsRequire.resolve("fumadocs-core/package.json")
  const fcRequire = createRequire(fcPkgPath)

  const remarkMod: unknown = fcRequire("remark")
  const remarkFactory = isObjectRecord(remarkMod) ? remarkMod.remark : undefined
  if (!isRemarkFactory(remarkFactory)) {
    throw new Error("Failed to load remark processor from fumadocs-core")
  }

  const remarkGfm = unwrapDefaultExport(fcRequire("remark-gfm"))
  const remarkHeadingMod: unknown = docsRequire(
    "fumadocs-core/mdx-plugins/remark-heading",
  )
  const remarkHeading = isObjectRecord(remarkHeadingMod)
    ? remarkHeadingMod.remarkHeading
    : undefined
  if (typeof remarkHeading !== "function") {
    throw new Error(
      "Failed to load remarkHeading from fumadocs-core/mdx-plugins/remark-heading",
    )
  }

  const fmPkgPath = docsRequire.resolve("fumadocs-mdx/package.json")
  const fmRequire = createRequire(fmPkgPath)
  const mdxEntry = fmRequire.resolve("@mdx-js/mdx")
  const mdxRequire = createRequire(mdxEntry)
  const remarkMdx = unwrapDefaultExport(mdxRequire("remark-mdx"))

  return {
    mdx: remarkFactory().use(remarkMdx).use(remarkGfm).use(remarkHeading),
    markdown: remarkFactory().use(remarkGfm).use(remarkHeading),
  }
}

const PROCESSORS = createFumadocsHeadingProcessors()

const FRONTMATTER_RE = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/
const EXTERNAL_OR_PROTOCOL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i

export interface ExtractedMdxLink {
  readonly url: string
  readonly line: number
}

export interface ExtractedMdxDocumentLinks {
  readonly headingSlugs: ReadonlySet<string>
  readonly links: readonly ExtractedMdxLink[]
}

export function readJsxStringAttr(
  node: AstNode,
  attrName: string,
): string | null {
  if (!Array.isArray(node.attributes)) {
    return null
  }
  for (const attr of node.attributes) {
    if (!isObjectRecord(attr)) {
      continue
    }
    if (
      attr.type === "mdxJsxAttribute" &&
      attr.name === attrName &&
      typeof attr.value === "string"
    ) {
      return attr.value
    }
  }
  return null
}

function parseBodyTree(body: string): {
  readonly tree: AstNode
  readonly processor: RemarkProcessor
} {
  try {
    return { tree: PROCESSORS.mdx.parse(body), processor: PROCESSORS.mdx }
  } catch {
    return {
      tree: PROCESSORS.markdown.parse(body),
      processor: PROCESSORS.markdown,
    }
  }
}

export interface ParsedMdxDocument {
  readonly tree: AstNode
  readonly lineOffset: number
  readonly headingSlugs: ReadonlySet<string>
}

export function parseMdxDocumentWithHeadings(
  content: string,
): ParsedMdxDocument {
  const fmMatch = FRONTMATTER_RE.exec(content)
  const lineOffset = fmMatch ? fmMatch[0].split(/\r?\n/).length - 1 : 0
  const body = fmMatch ? content.slice(fmMatch[0].length) : content

  const { tree, processor } = parseBodyTree(body)
  const vfile: HeadingVFile = { data: {} }
  processor.runSync(tree, vfile)

  const headingSlugs = new Set<string>()
  for (const entry of vfile.data.toc ?? []) {
    if (typeof entry.url === "string" && entry.url.startsWith("#")) {
      const slug = entry.url.slice(1)
      if (slug.length > 0) {
        headingSlugs.add(slug)
      }
    }
  }

  return { tree, lineOffset, headingSlugs }
}

export function extractMdxHeadingsAndLinks(
  content: string,
): ExtractedMdxDocumentLinks {
  const { tree, lineOffset, headingSlugs } =
    parseMdxDocumentWithHeadings(content)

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

  const links: ExtractedMdxLink[] = []
  const visit = (node: AstNode) => {
    const startLine = (node.position?.start?.line ?? 1) + lineOffset
    if (node.type === "link" && typeof node.url === "string") {
      links.push({ url: node.url, line: startLine })
    } else if (
      node.type === "linkReference" &&
      typeof node.identifier === "string"
    ) {
      const targetUrl = definitions.get(node.identifier.toLowerCase())
      if (targetUrl !== undefined) {
        links.push({ url: targetUrl, line: startLine })
      }
    } else if (
      (node.type === "mdxJsxFlowElement" ||
        node.type === "mdxJsxTextElement") &&
      node.name === "a"
    ) {
      const href = readJsxStringAttr(node, "href")
      if (href !== null) {
        links.push({ url: href, line: startLine })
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

  return { headingSlugs, links }
}

export function mdxFilePathToDocRoute(relPosix: string): string {
  const withoutDocsPrefix = relPosix.startsWith("docs/")
    ? relPosix.slice("docs/".length)
    : relPosix
  const withoutExt = withoutDocsPrefix.endsWith(".mdx")
    ? withoutDocsPrefix.slice(0, -".mdx".length)
    : withoutDocsPrefix
  if (withoutExt === "index") {
    return "/docs"
  }
  if (withoutExt.endsWith("/index")) {
    return `/docs/${withoutExt.slice(0, -"/index".length)}`
  }
  return `/docs/${withoutExt}`
}

function safeDecodeFragment(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

function normalizeRoutePath(rawPath: string): string {
  const collapsed = rawPath.replace(/\/{2,}/g, "/")
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") || "/" : collapsed
}

export interface MdxLinkDocEntry {
  readonly filePath: string
  readonly route: string
  readonly content: string
}

export interface ValidateMdxLinksOptions {
  readonly docs: readonly MdxLinkDocEntry[]
  readonly validRoutes: ReadonlySet<string>
  readonly validStaticEndpoints?: ReadonlySet<string> | undefined
  readonly headingAliases?: ReadonlyMap<string, ReadonlySet<string>> | undefined
}

export function validateMdxLinks({
  docs,
  validRoutes,
  validStaticEndpoints = new Set<string>(),
  headingAliases,
}: ValidateMdxLinksOptions): string[] {
  const extractedByDoc = docs.map((doc) => ({
    doc,
    extracted: extractMdxHeadingsAndLinks(doc.content),
  }))

  const headingsByRoute = new Map<string, ReadonlySet<string>>()
  for (const { doc, extracted } of extractedByDoc) {
    headingsByRoute.set(doc.route, extracted.headingSlugs)
  }

  const hasAnchorOnRoute = (route: string, fragment: string): boolean => {
    if (headingsByRoute.get(route)?.has(fragment)) {
      return true
    }
    return headingAliases?.get(route)?.has(fragment) ?? false
  }

  const errors: string[] = []

  for (const { doc, extracted } of extractedByDoc) {
    for (const link of extracted.links) {
      const url = link.url.trim()
      if (url.length === 0 || EXTERNAL_OR_PROTOCOL_RE.test(url)) {
        continue
      }

      const loc = `${doc.filePath}:${link.line}`
      if (!url.startsWith("/") && !url.startsWith("#")) {
        errors.push(
          `${loc}: Relative internal link "${url}" must start with "/" or "#"`,
        )
        continue
      }

      const hashIdx = url.indexOf("#")
      const beforeHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url
      const rawFragment = hashIdx >= 0 ? url.slice(hashIdx + 1) : null
      const queryIdx = beforeHash.indexOf("?")
      const rawPathname =
        queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash

      if (rawPathname === "") {
        if (rawFragment === null || rawFragment.length === 0) {
          errors.push(`${loc}: Empty fragment anchor "${url}"`)
          continue
        }
        const fragment = safeDecodeFragment(rawFragment)
        if (!hasAnchorOnRoute(doc.route, fragment)) {
          errors.push(
            `${loc}: Broken same-page anchor "${url}" (no heading with id "${fragment}" on ${doc.route})`,
          )
        }
        continue
      }

      const normalizedPath = normalizeRoutePath(rawPathname)
      const isKnownRoute = validRoutes.has(normalizedPath)
      const isKnownEndpoint = validStaticEndpoints.has(normalizedPath)

      if (!isKnownRoute && !isKnownEndpoint) {
        errors.push(
          `${loc}: Broken internal link "${url}" (route "${normalizedPath}" does not exist)`,
        )
        continue
      }

      if (rawFragment !== null) {
        if (rawFragment.length === 0) {
          errors.push(`${loc}: Empty fragment anchor in internal link "${url}"`)
          continue
        }
        if (headingsByRoute.has(normalizedPath)) {
          const fragment = safeDecodeFragment(rawFragment)
          if (!hasAnchorOnRoute(normalizedPath, fragment)) {
            errors.push(
              `${loc}: Broken anchor in internal link "${url}" (no heading with id "${fragment}" on ${normalizedPath})`,
            )
          }
        }
      }
    }
  }

  return errors
}

export function buildCanonicalMdxLinkInventory(options: {
  readonly rootDir: string
  readonly docs: readonly MdxLinkDocEntry[]
  readonly publicUiSlugs: ReadonlySet<string>
  readonly demoSlugs: ReadonlySet<string>
}): {
  readonly validRoutes: ReadonlySet<string>
  readonly validStaticEndpoints: ReadonlySet<string>
} {
  const { rootDir, docs, publicUiSlugs, demoSlugs } = options
  const validRoutes = new Set<string>()
  const validStaticEndpoints = new Set<string>([
    "/registry.json",
    "/r/registry.json",
    "/llms.txt",
    "/llms-full.txt",
    "/docs.md",
    "/recipes.md",
    "/robots.txt",
    "/sitemap.xml",
    "/favicon.svg",
    "/api/search.json",
    "/og/index.png",
  ])

  const registryPath = path.join(rootDir, "registry.json")
  if (fs.existsSync(registryPath)) {
    const inventory = deriveDefaultExpectedInventory(rootDir)
    for (const route of inventory.expectedRoutes) {
      validRoutes.add(route)
    }
    for (const previewRoute of inventory.expectedPreviewRoutes) {
      validRoutes.add(previewRoute)
    }
    for (const itemName of inventory.expectedRegistryItems) {
      validStaticEndpoints.add(`/r/${itemName}.json`)
    }
  } else {
    for (const route of deriveExpectedPublicRoutes(rootDir)) {
      validRoutes.add(route)
    }
    for (const slug of publicUiSlugs) {
      validStaticEndpoints.add(`/r/${slug}.json`)
    }
    for (const demo of demoSlugs) {
      validStaticEndpoints.add(`/r/${demo}.json`)
      validRoutes.add(`/preview/${demo}`)
    }
  }

  for (const doc of docs) {
    validRoutes.add(doc.route)
    validStaticEndpoints.add(
      doc.route === "/docs" ? "/docs.md" : `${doc.route}.md`,
    )
  }

  for (const recipeRoute of RECIPE_DETAIL_ROUTES) {
    validStaticEndpoints.add(`${recipeRoute}.md`)
  }

  for (const route of validRoutes) {
    if (route === "/") {
      validStaticEndpoints.add("/og/index.png")
    } else if (!route.startsWith("/preview/")) {
      validStaticEndpoints.add(`/og${route}.png`)
    }
  }

  return { validRoutes, validStaticEndpoints }
}
