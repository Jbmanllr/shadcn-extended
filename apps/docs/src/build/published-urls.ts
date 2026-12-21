import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { structure } from "fumadocs-core/mdx-plugins"

import { PLAYGROUND_SLUGS } from "../lib/catalog/playgrounds.ts"
import { recipeHref, recipes } from "../lib/catalog/recipes.ts"
import { mdxRelativePaths } from "./mdx-files.ts"
import {
  buildStaticRedirectsMap,
  normalizeRoutePath,
  parseRedirectsFile,
  resolveStaticRedirectChain,
  validateRedirects,
  type ParsedRedirectsResult,
  type RedirectRule,
} from "./redirects-audit.ts"
import {
  DEFAULT_DOCS_APP_DIR,
  DEFAULT_HEADING_ALIASES_PATH,
  DEFAULT_REPO_ROOT_DIR,
  isValidAnchorId,
  mdxFilePathToDocRoute,
  readHeadingAliases,
  validateHeadingAliases,
  type HeadingAliasesRegistry,
} from "./rehype-heading-aliases.ts"

export const DEFAULT_PUBLISHED_URLS_PATH = path.join(
  DEFAULT_DOCS_APP_DIR,
  "published-urls.json",
)
export const DEFAULT_REDIRECTS_PATH = path.join(
  DEFAULT_DOCS_APP_DIR,
  "public",
  "_redirects",
)

export const PUBLISHED_DOCS_SECTIONS = [
  "quick-start",
  "learn",
  "guides",
  "reference",
  "components",
] as const

const CORE_PUBLIC_ROUTES = [
  "/",
  "/components",
  "/docs",
  "/playgrounds",
] as const

const FRONTMATTER_RE = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/

export interface PublishedUrlsManifest {
  readonly routes: Readonly<Record<string, readonly string[]>>
}

export interface GeneratePublishedUrlsOptions {
  readonly rootDir?: string | undefined
  readonly headingAliases?: HeadingAliasesRegistry | undefined
}

export interface DiffPublishedUrlsInput {
  readonly committed: PublishedUrlsManifest
  readonly current: PublishedUrlsManifest
  readonly redirects?:
    string | ParsedRedirectsResult | readonly RedirectRule[] | undefined
  readonly headingAliases?: HeadingAliasesRegistry | undefined
}

export interface DiffPublishedUrlsResult {
  readonly ok: boolean
  readonly errors: readonly string[]
}

function compareStrings(a: string, b: string): number {
  return a.localeCompare(b, "en")
}

function stripFrontmatter(source: string): string {
  const match = FRONTMATTER_RE.exec(source)
  return match ? source.slice(match[0].length) : source
}

export function extractMdxHeadingAnchors(mdxSource: string): string[] {
  const body = stripFrontmatter(mdxSource)
  const structured = structure(body, [], {
    types: (node) =>
      node.type === "heading" &&
      typeof node.depth === "number" &&
      node.depth >= 2 &&
      node.depth <= 6,
  })
  const anchors = new Set<string>()
  for (const heading of structured.headings) {
    if (heading.id.length > 0) {
      anchors.add(heading.id)
    }
  }
  return [...anchors].sort(compareStrings)
}

function collectPublishedDocMdxFiles(rootDir: string): Map<string, string> {
  const docsDir = path.join(rootDir, "docs")
  const filesByRoute = new Map<string, string>()

  const rootIndex = path.join(docsDir, "index.mdx")
  if (fs.existsSync(rootIndex)) {
    filesByRoute.set("/docs", rootIndex)
  }

  for (const section of PUBLISHED_DOCS_SECTIONS) {
    const sectionDir = path.join(docsDir, section)
    for (const relPath of mdxRelativePaths(sectionDir)) {
      const absPath = path.join(sectionDir, relPath)
      const route = mdxFilePathToDocRoute(docsDir, absPath)
      if (route !== null) {
        filesByRoute.set(route, absPath)
      }
    }
  }

  return filesByRoute
}

export function extractAuthoredAnchorsByRoute(
  rootDir: string = DEFAULT_REPO_ROOT_DIR,
): Record<string, string[]> {
  const routes = new Set<string>([
    ...CORE_PUBLIC_ROUTES,
    ...PLAYGROUND_SLUGS.map((slug) => `/playgrounds/${slug}`),
    "/recipes",
    ...recipes.map(recipeHref),
  ])

  const docFilesByRoute = collectPublishedDocMdxFiles(rootDir)
  for (const docRoute of docFilesByRoute.keys()) {
    routes.add(docRoute)
  }

  const sortedRoutes = [...routes].sort(compareStrings)
  const anchorsByRoute: Record<string, string[]> = {}
  for (const route of sortedRoutes) {
    const mdxPath = docFilesByRoute.get(route)
    anchorsByRoute[route] = mdxPath
      ? extractMdxHeadingAnchors(fs.readFileSync(mdxPath, "utf8"))
      : []
  }
  return anchorsByRoute
}

export function generatePublishedUrlsManifest(
  options: GeneratePublishedUrlsOptions = {},
): PublishedUrlsManifest {
  const rootDir = options.rootDir ?? DEFAULT_REPO_ROOT_DIR
  const headingAliases = options.headingAliases ?? {}
  const authoredByRoute = extractAuthoredAnchorsByRoute(rootDir)
  const routes: Record<string, string[]> = {}

  for (const [route, authoredAnchors] of Object.entries(authoredByRoute)) {
    const anchorSet = new Set<string>(authoredAnchors)
    const routeAliases = Object.hasOwn(headingAliases, route)
      ? headingAliases[route]
      : undefined
    if (routeAliases) {
      for (const aliasId of Object.keys(routeAliases)) {
        if (isValidAnchorId(aliasId)) {
          anchorSet.add(aliasId)
        }
      }
    }
    routes[route] = [...anchorSet].sort(compareStrings)
  }

  return { routes }
}

export function serializePublishedUrlsManifest(
  manifest: PublishedUrlsManifest,
): string {
  const routes = Object.keys(manifest.routes).sort(compareStrings)
  const lines = ["{", '  "routes": {']
  routes.forEach((route, idx) => {
    const anchors = [...new Set(manifest.routes[route] ?? [])].sort(
      compareStrings,
    )
    const comma = idx < routes.length - 1 ? "," : ""
    const keyPrefix = `    ${JSON.stringify(route)}: `
    if (anchors.length === 0) {
      lines.push(`${keyPrefix}[]${comma}`)
      return
    }
    const inline = `${keyPrefix}[${anchors.map((anchor) => JSON.stringify(anchor)).join(", ")}]${comma}`
    if (inline.length <= 80) {
      lines.push(inline)
      return
    }
    lines.push(`${keyPrefix}[`)
    anchors.forEach((anchor, anchorIdx) => {
      const itemComma = anchorIdx < anchors.length - 1 ? "," : ""
      lines.push(`      ${JSON.stringify(anchor)}${itemComma}`)
    })
    lines.push(`    ]${comma}`)
  })
  lines.push("  }", "}", "")
  return lines.join("\n")
}

export function readPublishedUrlsManifest(
  filePath: string = DEFAULT_PUBLISHED_URLS_PATH,
): PublishedUrlsManifest {
  const raw = fs.readFileSync(filePath, "utf8")
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (cause) {
    throw new Error(`Invalid JSON in published URLs manifest ${filePath}`, {
      cause,
    })
  }
  if (
    parsed === null ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    !("routes" in parsed)
  ) {
    throw new Error(
      `Published URLs manifest ${filePath} must contain a top-level "routes" object`,
    )
  }
  const rawRoutes = (parsed as { readonly routes: unknown }).routes
  if (
    rawRoutes === null ||
    typeof rawRoutes !== "object" ||
    Array.isArray(rawRoutes)
  ) {
    throw new Error(
      `Published URLs manifest ${filePath}: "routes" must be an object mapping routes to anchor arrays`,
    )
  }

  const routes: Record<string, string[]> = {}
  for (const [rawRoute, rawAnchors] of Object.entries(
    rawRoutes as Record<string, unknown>,
  )) {
    if (!rawRoute.startsWith("/")) {
      throw new Error(
        `Published URLs manifest ${filePath}: route "${rawRoute}" must start with "/"`,
      )
    }
    if (
      !Array.isArray(rawAnchors) ||
      rawAnchors.some((entry) => typeof entry !== "string")
    ) {
      throw new Error(
        `Published URLs manifest ${filePath}: anchors for "${rawRoute}" must be an array of strings`,
      )
    }
    routes[normalizeRoutePath(rawRoute)] = [...(rawAnchors as string[])]
  }

  return { routes }
}

export function writePublishedUrlsManifest(
  options: GeneratePublishedUrlsOptions & {
    readonly outputPath?: string | undefined
  } = {},
): PublishedUrlsManifest {
  const manifest = generatePublishedUrlsManifest(options)
  const outputPath = options.outputPath ?? DEFAULT_PUBLISHED_URLS_PATH
  fs.writeFileSync(outputPath, serializePublishedUrlsManifest(manifest), "utf8")
  return manifest
}

function normalizeManifestRoutes(
  manifest: PublishedUrlsManifest,
): Map<string, Set<string>> {
  const normalized = new Map<string, Set<string>>()
  for (const [rawRoute, anchors] of Object.entries(manifest.routes)) {
    const route = normalizeRoutePath(rawRoute)
    const set = normalized.get(route) ?? new Set<string>()
    for (const anchor of anchors) {
      set.add(anchor)
    }
    normalized.set(route, set)
  }
  return normalized
}

function normalizeRedirectsInput(
  redirects: DiffPublishedUrlsInput["redirects"],
): ParsedRedirectsResult {
  if (redirects === undefined) {
    return { rules: [], errors: [] }
  }
  if (typeof redirects === "string") {
    return parseRedirectsFile(redirects)
  }
  if (Array.isArray(redirects)) {
    return { rules: redirects as readonly RedirectRule[], errors: [] }
  }
  return redirects as ParsedRedirectsResult
}

function validateDiffHeadingAliases(
  aliases: HeadingAliasesRegistry,
  currentAnchorsByRoute: ReadonlyMap<string, ReadonlySet<string>>,
  errors: string[],
): void {
  for (const [rawRoute, routeAliases] of Object.entries(aliases)) {
    const route = normalizeRoutePath(rawRoute)
    const currentAnchors = currentAnchorsByRoute.get(route)
    if (!currentAnchors) {
      errors.push(
        `Heading alias route "${route}" does not exist in current published routes`,
      )
      continue
    }

    const aliasKeys = new Set(Object.keys(routeAliases))
    for (const [aliasId, targetId] of Object.entries(routeAliases)) {
      if (!isValidAnchorId(aliasId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" has invalid anchor ID "${aliasId}"`,
        )
        continue
      }
      if (targetId === null) {
        continue
      }
      if (!isValidAnchorId(targetId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" has invalid target ID "${targetId}"`,
        )
        continue
      }
      if (targetId === aliasId) {
        errors.push(
          `Heading alias "${route}#${aliasId}" cannot alias to itself`,
        )
        continue
      }
      if (aliasKeys.has(targetId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" targets another alias "${targetId}" instead of a canonical heading`,
        )
        continue
      }
      if (!currentAnchors.has(targetId)) {
        errors.push(
          `Heading alias "${route}#${aliasId}" targets missing heading "${route}#${targetId}"`,
        )
      }
    }
  }
}

export function diffPublishedUrls({
  committed,
  current,
  redirects,
  headingAliases = {},
}: DiffPublishedUrlsInput): DiffPublishedUrlsResult {
  const errors: string[] = []
  const committedByRoute = normalizeManifestRoutes(committed)
  const currentByRoute = normalizeManifestRoutes(current)

  const normalizedAliases: Record<
    string,
    Readonly<Record<string, string | null>>
  > = {}
  for (const [rawRoute, routeAliases] of Object.entries(headingAliases)) {
    normalizedAliases[normalizeRoutePath(rawRoute)] = routeAliases
  }

  validateDiffHeadingAliases(normalizedAliases, currentByRoute, errors)

  // Build effective live anchor map (authored current anchors + valid alias IDs)
  // so fragment redirects targeting an aliased anchor also resolve cleanly.
  const effectiveAnchorsByRoute: Record<string, string[]> = {}
  for (const [route, anchors] of currentByRoute.entries()) {
    const combined = new Set<string>(anchors)
    const routeAliases = normalizedAliases[route]
    if (routeAliases) {
      for (const aliasId of Object.keys(routeAliases)) {
        if (isValidAnchorId(aliasId)) {
          combined.add(aliasId)
        }
      }
    }
    effectiveAnchorsByRoute[route] = [...combined].sort(compareStrings)
  }

  const parsedRedirects = normalizeRedirectsInput(redirects)
  const redirectsValidation = validateRedirects(
    parsedRedirects,
    currentByRoute.keys(),
    { anchorsByRoute: effectiveAnchorsByRoute },
  )
  errors.push(...redirectsValidation.errors)

  const staticRedirectsByFrom = buildStaticRedirectsMap(parsedRedirects.rules)

  // 1. Every committed route leaving current must have a permanent 301/308 redirect chain to a live route.
  for (const [committedRoute, committedAnchors] of committedByRoute.entries()) {
    if (!currentByRoute.has(committedRoute)) {
      const resolution = resolveStaticRedirectChain(
        committedRoute,
        staticRedirectsByFrom,
      )
      if (resolution.kind === "none") {
        errors.push(
          `Removed published route "${committedRoute}" is missing a permanent (301/308) redirect rule in _redirects`,
        )
      } else if (resolution.kind === "external") {
        errors.push(
          `Removed published route "${committedRoute}" must redirect permanently to an active site route (got external "${resolution.targetUrl}")`,
        )
      } else if (resolution.kind === "resolved") {
        if (!resolution.allPermanent) {
          const statuses = resolution.chain
            .map((rule) => rule.status)
            .join(" -> ")
          errors.push(
            `Removed published route "${committedRoute}" must use permanent redirect status 301 or 308 (got ${statuses})`,
          )
        }
        if (!currentByRoute.has(resolution.targetRoute)) {
          const alreadyReported = errors.some((entry) =>
            entry.includes(
              `redirect "${committedRoute}" resolves to non-existent route "${resolution.targetRoute}"`,
            ),
          )
          if (!alreadyReported) {
            errors.push(
              `Removed published route "${committedRoute}" redirects to non-existent route "${resolution.targetRoute}"`,
            )
          }
        }
      }
      continue
    }

    // 2. Every committed heading anchor leaving a still-live route needs a valid heading alias.
    const currentAnchors = currentByRoute.get(committedRoute)!
    const routeAliases = normalizedAliases[committedRoute]
    for (const anchor of committedAnchors) {
      if (currentAnchors.has(anchor)) {
        continue
      }
      if (!routeAliases || !Object.hasOwn(routeAliases, anchor)) {
        errors.push(
          `Removed heading anchor "${committedRoute}#${anchor}" is missing a heading alias in heading-aliases.json`,
        )
        continue
      }
      const targetId = routeAliases[anchor]
      if (
        targetId !== null &&
        (!currentAnchors.has(targetId) ||
          targetId === anchor ||
          Object.hasOwn(routeAliases, targetId))
      ) {
        const alreadyReported = errors.some((entry) =>
          entry.includes(`Heading alias "${committedRoute}#${anchor}"`),
        )
        if (!alreadyReported) {
          errors.push(
            `Removed heading anchor "${committedRoute}#${anchor}" has invalid alias target "${targetId}"`,
          )
        }
      }
    }
  }

  // 3. Every new route or heading anchor in current must be recorded in committed published-urls.json.
  for (const [currentRoute, currentAnchors] of currentByRoute.entries()) {
    const committedAnchors = committedByRoute.get(currentRoute)
    if (!committedAnchors) {
      errors.push(
        `New published route "${currentRoute}" is missing from committed published-urls.json (regenerate apps/docs/published-urls.json)`,
      )
      continue
    }
    for (const anchor of currentAnchors) {
      if (!committedAnchors.has(anchor)) {
        errors.push(
          `New heading anchor "${currentRoute}#${anchor}" is missing from committed published-urls.json (regenerate apps/docs/published-urls.json)`,
        )
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  }
}

const isMainModule =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  const mode = process.argv.includes("--write") ? "write" : "check"
  const headingAliases = readHeadingAliases(DEFAULT_HEADING_ALIASES_PATH)
  if (mode === "write") {
    const authored = extractAuthoredAnchorsByRoute(DEFAULT_REPO_ROOT_DIR)
    const aliasValidation = validateHeadingAliases(headingAliases, authored)
    if (!aliasValidation.ok) {
      for (const error of aliasValidation.errors) {
        console.error(`[published-urls] ${error}`)
      }
      process.exitCode = 1
    } else {
      const manifest = writePublishedUrlsManifest({
        rootDir: DEFAULT_REPO_ROOT_DIR,
        headingAliases,
      })
      const routeCount = Object.keys(manifest.routes).length
      const anchorCount = Object.values(manifest.routes).reduce(
        (sum, anchors) => sum + anchors.length,
        0,
      )
      console.log(
        `[published-urls] Wrote ${DEFAULT_PUBLISHED_URLS_PATH} (${routeCount} routes, ${anchorCount} anchors).`,
      )
    }
  } else {
    const authored = extractAuthoredAnchorsByRoute(DEFAULT_REPO_ROOT_DIR)
    const aliasValidation = validateHeadingAliases(headingAliases, authored)
    const current = generatePublishedUrlsManifest({
      rootDir: DEFAULT_REPO_ROOT_DIR,
      headingAliases,
    })
    const committed = readPublishedUrlsManifest(DEFAULT_PUBLISHED_URLS_PATH)
    const redirects = fs.readFileSync(DEFAULT_REDIRECTS_PATH, "utf8")
    const diff = diffPublishedUrls({
      committed,
      current,
      redirects,
      headingAliases,
    })
    const allErrors = [...aliasValidation.errors, ...diff.errors]
    if (allErrors.length > 0) {
      for (const error of allErrors) {
        console.error(`[published-urls] ${error}`)
      }
      process.exitCode = 1
    } else {
      const routeCount = Object.keys(current.routes).length
      const anchorCount = Object.values(current.routes).reduce(
        (sum, anchors) => sum + anchors.length,
        0,
      )
      console.log(
        `[published-urls] OK (${routeCount} routes, ${anchorCount} anchors).`,
      )
    }
  }
}
