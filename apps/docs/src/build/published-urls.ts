import { execFileSync } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { remarkHeading } from "fumadocs-core/mdx-plugins"

import { PLAYGROUND_SLUGS } from "../lib/catalog/playgrounds.ts"
import { RECIPE_SECTIONS, recipeHref, recipes } from "../lib/catalog/recipes.ts"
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
  readonly authoredAnchorsByRoute?:
    Readonly<Record<string, readonly string[]>> | undefined
}

export interface DiffPublishedUrlsInput {
  readonly committed: PublishedUrlsManifest
  readonly current: PublishedUrlsManifest
  readonly redirects?:
    string | ParsedRedirectsResult | readonly RedirectRule[] | undefined
  readonly headingAliases?: HeadingAliasesRegistry | undefined
  readonly allowAdditions?: boolean | undefined
}

export interface DiffPublishedUrlsResult {
  readonly ok: boolean
  readonly errors: readonly string[]
}

export interface GitBaseContinuityOptions {
  readonly repoRoot?: string | undefined
  readonly baseRef?: string | undefined
  readonly manifestRelPath?: string | undefined
  readonly current: PublishedUrlsManifest
  readonly redirects?:
    string | ParsedRedirectsResult | readonly RedirectRule[] | undefined
  readonly headingAliases?: HeadingAliasesRegistry | undefined
}

export type GitBaseContinuityResult =
  | {
      readonly status: "skipped"
      readonly reason: "no-merge-base" | "missing-on-base"
      readonly ok: true
      readonly errors: readonly []
    }
  | {
      readonly status: "checked"
      readonly baseCommit: string
      readonly ok: boolean
      readonly errors: readonly string[]
    }

const GIT_REPO_ENV_VARS = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_PREFIX",
] as const

interface TocEntry {
  readonly url?: unknown
  readonly depth?: unknown
}

interface HeadingVFile {
  readonly data: {
    toc?: readonly TocEntry[] | undefined
  }
}

interface RemarkHeadingProcessor {
  use(plugin: unknown): RemarkHeadingProcessor
  parse(input: string): unknown
  runSync(tree: unknown, file: HeadingVFile): unknown
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isRemarkFactory(
  value: unknown,
): value is () => RemarkHeadingProcessor {
  return typeof value === "function"
}

function unwrapDefaultExport(mod: unknown): unknown {
  if (isObjectRecord(mod) && "default" in mod && mod.default !== undefined) {
    return mod.default
  }
  return mod
}

function createMdxHeadingProcessor(): RemarkHeadingProcessor {
  const docsRequire = createRequire(
    path.join(DEFAULT_DOCS_APP_DIR, "package.json"),
  )
  const fcRequire = createRequire(
    docsRequire.resolve("fumadocs-core/package.json"),
  )
  const remarkMod: unknown = fcRequire("remark")
  const remarkFactory = isObjectRecord(remarkMod) ? remarkMod.remark : undefined
  if (!isRemarkFactory(remarkFactory)) {
    throw new Error("Failed to load remark processor from fumadocs-core")
  }
  const remarkGfm = unwrapDefaultExport(fcRequire("remark-gfm"))
  const fmRequire = createRequire(
    docsRequire.resolve("fumadocs-mdx/package.json"),
  )
  const mdxRequire = createRequire(fmRequire.resolve("@mdx-js/mdx"))
  const remarkMdx = unwrapDefaultExport(mdxRequire("remark-mdx"))

  return remarkFactory().use(remarkMdx).use(remarkGfm).use(remarkHeading)
}

const MDX_HEADING_PROCESSOR = createMdxHeadingProcessor()

function compareStrings(a: string, b: string): number {
  return a.localeCompare(b, "en")
}

function stripFrontmatter(source: string): string {
  const match = FRONTMATTER_RE.exec(source)
  return match ? source.slice(match[0].length) : source
}

export function extractMdxHeadingAnchors(mdxSource: string): string[] {
  const body = stripFrontmatter(mdxSource)
  const tree = MDX_HEADING_PROCESSOR.parse(body)
  const vfile: HeadingVFile = { data: {} }
  MDX_HEADING_PROCESSOR.runSync(tree, vfile)
  const anchors = new Set<string>()
  for (const entry of vfile.data.toc ?? []) {
    if (
      typeof entry.depth === "number" &&
      entry.depth >= 2 &&
      entry.depth <= 6 &&
      typeof entry.url === "string" &&
      entry.url.startsWith("#")
    ) {
      const id = entry.url.slice(1)
      if (id.length > 0) {
        anchors.add(id)
      }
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
  const recipeRoutes = new Set(recipes.map(recipeHref))
  const recipeAnchors = RECIPE_SECTIONS.map((section) => section.id).sort(
    compareStrings,
  )
  const routes = new Set<string>([
    ...CORE_PUBLIC_ROUTES,
    ...PLAYGROUND_SLUGS.map((slug) => `/playgrounds/${slug}`),
    "/recipes",
    ...recipeRoutes,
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
      : recipeRoutes.has(route)
        ? [...recipeAnchors]
        : []
  }
  return anchorsByRoute
}

export function generatePublishedUrlsManifest(
  options: GeneratePublishedUrlsOptions = {},
): PublishedUrlsManifest {
  const rootDir = options.rootDir ?? DEFAULT_REPO_ROOT_DIR
  const headingAliases = options.headingAliases ?? {}
  const authoredByRoute =
    options.authoredAnchorsByRoute ?? extractAuthoredAnchorsByRoute(rootDir)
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

export function parsePublishedUrlsManifest(
  raw: string,
  sourceLabel: string,
): PublishedUrlsManifest {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (cause) {
    throw new Error(`Invalid JSON in published URLs manifest ${sourceLabel}`, {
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
      `Published URLs manifest ${sourceLabel} must contain a top-level "routes" object`,
    )
  }
  const rawRoutes = (parsed as { readonly routes: unknown }).routes
  if (
    rawRoutes === null ||
    typeof rawRoutes !== "object" ||
    Array.isArray(rawRoutes)
  ) {
    throw new Error(
      `Published URLs manifest ${sourceLabel}: "routes" must be an object mapping routes to anchor arrays`,
    )
  }

  const routes: Record<string, string[]> = {}
  for (const [rawRoute, rawAnchors] of Object.entries(
    rawRoutes as Record<string, unknown>,
  )) {
    if (!rawRoute.startsWith("/")) {
      throw new Error(
        `Published URLs manifest ${sourceLabel}: route "${rawRoute}" must start with "/"`,
      )
    }
    if (
      !Array.isArray(rawAnchors) ||
      rawAnchors.some((entry) => typeof entry !== "string")
    ) {
      throw new Error(
        `Published URLs manifest ${sourceLabel}: anchors for "${rawRoute}" must be an array of strings`,
      )
    }
    routes[normalizeRoutePath(rawRoute)] = [...(rawAnchors as string[])]
  }

  return { routes }
}

export function readPublishedUrlsManifest(
  filePath: string = DEFAULT_PUBLISHED_URLS_PATH,
): PublishedUrlsManifest {
  return parsePublishedUrlsManifest(fs.readFileSync(filePath, "utf8"), filePath)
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

export function diffPublishedUrls({
  committed,
  current,
  redirects,
  headingAliases = {},
  allowAdditions = false,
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

  const currentAnchorsRecord: Record<string, readonly string[]> = {}
  for (const [route, anchors] of currentByRoute.entries()) {
    currentAnchorsRecord[route] = [...anchors]
  }
  const aliasValidation = validateHeadingAliases(
    normalizedAliases,
    currentAnchorsRecord,
    { checkCollisions: false },
  )
  errors.push(...aliasValidation.errors)

  // Build effective live anchor map (authored current anchors + valid alias IDs)
  // so fragment redirects and redirected-route anchor continuity checks resolve
  // against live headings and aliases alike.
  const effectiveAnchorsByRoute: Record<string, string[]> = {}
  const effectiveAnchorSetsByRoute = new Map<string, ReadonlySet<string>>()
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
    effectiveAnchorSetsByRoute.set(route, combined)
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

  // 1. Every committed route leaving current must have a permanent 301/308 redirect chain to a live route,
  // and preserve its heading anchors on the target unless redirecting to an explicit fragment.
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
        } else if (resolution.targetFragment === null) {
          const targetAnchors =
            effectiveAnchorSetsByRoute.get(resolution.targetRoute) ??
            new Set<string>()
          for (const anchor of committedAnchors) {
            if (!targetAnchors.has(anchor)) {
              errors.push(
                `Removed published route "${committedRoute}" redirects to "${resolution.targetRoute}" without preserving heading anchor "#${anchor}" (add an alias under "${resolution.targetRoute}" in heading-aliases.json)`,
              )
            }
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
  if (!allowAdditions) {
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
  }

  return {
    ok: errors.length === 0,
    errors,
  }
}

function cleanGitEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of GIT_REPO_ENV_VARS) {
    delete env[key]
  }
  return env
}

function tryGitOutput(
  repoRoot: string,
  args: readonly string[],
): string | null {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 16 * 1024 * 1024,
      env: cleanGitEnv(),
    })
  } catch {
    return null
  }
}

export function checkPublishedUrlsGitBaseContinuity({
  repoRoot = DEFAULT_REPO_ROOT_DIR,
  baseRef,
  manifestRelPath = "apps/docs/published-urls.json",
  current,
  redirects,
  headingAliases = {},
}: GitBaseContinuityOptions): GitBaseContinuityResult {
  const candidateRefs = baseRef ? [baseRef] : ["origin/main", "main"]
  let baseCommit: string | null = null
  for (const candidate of candidateRefs) {
    const resolved = tryGitOutput(repoRoot, ["merge-base", candidate, "HEAD"])
    if (resolved && resolved.trim().length > 0) {
      baseCommit = resolved.trim()
      break
    }
  }

  if (baseCommit === null) {
    return {
      status: "skipped",
      reason: "no-merge-base",
      ok: true,
      errors: [],
    }
  }

  const normalizedRel = manifestRelPath.replaceAll("\\", "/")
  const baseRaw = tryGitOutput(repoRoot, [
    "show",
    `${baseCommit}:${normalizedRel}`,
  ])
  if (baseRaw === null) {
    return {
      status: "skipped",
      reason: "missing-on-base",
      ok: true,
      errors: [],
    }
  }

  const baseManifest = parsePublishedUrlsManifest(
    baseRaw,
    `${baseCommit}:${normalizedRel}`,
  )
  const diff = diffPublishedUrls({
    committed: baseManifest,
    current,
    redirects,
    headingAliases,
    allowAdditions: true,
  })

  return {
    status: "checked",
    baseCommit,
    ok: diff.ok,
    errors: diff.errors,
  }
}

const isMainModule =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  const mode = process.argv.includes("--write") ? "write" : "check"
  const headingAliases = readHeadingAliases(DEFAULT_HEADING_ALIASES_PATH)
  const authored = extractAuthoredAnchorsByRoute(DEFAULT_REPO_ROOT_DIR)
  const aliasValidation = validateHeadingAliases(headingAliases, authored)

  if (mode === "write") {
    if (!aliasValidation.ok) {
      for (const error of aliasValidation.errors) {
        console.error(`[published-urls] ${error}`)
      }
      process.exitCode = 1
    } else {
      const manifest = writePublishedUrlsManifest({
        rootDir: DEFAULT_REPO_ROOT_DIR,
        headingAliases,
        authoredAnchorsByRoute: authored,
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
    const current = generatePublishedUrlsManifest({
      rootDir: DEFAULT_REPO_ROOT_DIR,
      headingAliases,
      authoredAnchorsByRoute: authored,
    })
    const committed = readPublishedUrlsManifest(DEFAULT_PUBLISHED_URLS_PATH)
    const redirects = fs.readFileSync(DEFAULT_REDIRECTS_PATH, "utf8")
    const diff = diffPublishedUrls({
      committed,
      current,
      redirects,
      headingAliases,
    })
    const allErrors = [...new Set([...aliasValidation.errors, ...diff.errors])]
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
