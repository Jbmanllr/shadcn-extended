import { recipeHref, recipes } from "../../recipes/catalog.ts"
import { execFileSync } from "node:child_process"

import {
  isPlaygroundSlug,
  PLAYGROUND_CATALOG_BY_SLUG,
} from "../../playgrounds/playground-catalog.ts"
import { SITE_CONFIG, type SiteConfig } from "../site-config.ts"
import { normalizeOrigin } from "../site-config-core.mjs"
import { canonicalUrl, isIndexable, normalizePathname } from "./seo.ts"

export type GitExecutor = (args: readonly string[], cwd: string) => string

export interface ResolveGitLastmodOptions {
  readonly cwd: string
  readonly execGit?: GitExecutor | undefined
}

export interface BuildSitemapOptions {
  readonly siteUrl?: string | undefined
  readonly lastmodByRoute?: ReadonlyMap<string, string> | undefined
  readonly cwd?: string | undefined
  readonly execGit?: GitExecutor | undefined
}

const EXCLUDED_EXTENSIONS = new Set([
  ".md",
  ".mdx",
  ".txt",
  ".json",
  ".xml",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".svg",
  ".ico",
  ".css",
  ".js",
  ".mjs",
  ".woff2",
])

function defaultExecGit(args: readonly string[], cwd: string): string {
  return execFileSync("git", [...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 16 * 1024 * 1024,
  })
}

export function isPublicSitemapRoute(rawPath: string): boolean {
  const pathname = normalizePathname(rawPath)
  if (
    pathname === "/404" ||
    pathname.startsWith("/404/") ||
    pathname === "/404.html" ||
    pathname === "/__spa-fallback.html" ||
    pathname === "/preview" ||
    pathname.startsWith("/preview/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/r" ||
    pathname.startsWith("/r/") ||
    pathname === "/og" ||
    pathname.startsWith("/og/")
  ) {
    return false
  }

  const lower = pathname.toLowerCase()
  for (const ext of EXCLUDED_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return false
    }
  }
  return true
}

function pickLatestIsoTimestamp(
  current: string | undefined,
  candidate: string | undefined,
): string | undefined {
  if (!candidate) {
    return current
  }
  const candidateMs = Date.parse(candidate)
  if (Number.isNaN(candidateMs)) {
    return current
  }
  if (!current) {
    return candidate
  }
  const currentMs = Date.parse(current)
  if (Number.isNaN(currentMs) || candidateMs > currentMs) {
    return candidate
  }
  return current
}

export function resolveGitLastmodMap(
  options: ResolveGitLastmodOptions,
): ReadonlyMap<string, string> {
  const execGit = options.execGit ?? defaultExecGit
  const fileDates = new Map<string, string>()

  let shallowRaw: string
  try {
    shallowRaw = execGit(["rev-parse", "--is-shallow-repository"], options.cwd)
  } catch {
    return fileDates
  }

  if (shallowRaw.trim() === "true") {
    return fileDates
  }

  let logOutput: string
  try {
    logOutput = execGit(
      ["log", "--format=COMMIT:%cI", "--name-only"],
      options.cwd,
    )
  } catch {
    return fileDates
  }

  let currentDate: string | null = null
  for (const rawLine of logOutput.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.length === 0) {
      continue
    }
    if (line.startsWith("COMMIT:")) {
      const iso = line.slice("COMMIT:".length).trim()
      currentDate = iso.length > 0 ? iso : null
      continue
    }
    if (currentDate !== null) {
      const latest = pickLatestIsoTimestamp(fileDates.get(line), currentDate)
      if (latest) {
        fileDates.set(line, latest)
      }
    }
  }

  return fileDates
}

export function routeToCandidateSourcePaths(
  pathname: string,
): readonly string[] {
  const normalized = normalizePathname(pathname)
  if (normalized === "/") {
    return ["apps/docs/src/routes/home.tsx"]
  }
  if (normalized === "/docs") {
    return ["docs/index.mdx", "docs/index.md", "apps/docs/src/routes/docs.tsx"]
  }
  if (normalized === "/components") {
    return ["apps/docs/src/routes/components.tsx"]
  }
  if (normalized === "/recipes") {
    return [
      "apps/docs/src/recipes/catalog.ts",
      "apps/docs/src/routes/recipes.index.tsx",
    ]
  }
  const recipe = recipes.find((entry) => recipeHref(entry) === normalized)
  if (recipe)
    return [
      "apps/docs/src/recipes/examples/" + recipe.slug + ".tsx",
      "apps/docs/src/recipes/catalog.ts",
      "apps/docs/src/routes/recipes.$slug.tsx",
    ]

  if (normalized === "/playgrounds") {
    return [
      "apps/docs/src/routes/playgrounds.index.tsx",
      "apps/docs/src/playgrounds/playground-catalog.ts",
    ]
  }
  if (normalized === "/families") {
    return [
      "apps/docs/src/routes/families.index.tsx",
      "apps/docs/src/families/taxonomy.ts",
    ]
  }
  if (normalized.startsWith("/families/")) {
    const slug = normalized.slice("/families/".length)
    const familyPagePath =
      slug === "ai"
        ? "apps/docs/src/families/pages/ai"
        : `apps/docs/src/families/pages/${slug}.tsx`
    return [
      familyPagePath,
      "apps/docs/src/routes/families.$family.tsx",
      "apps/docs/src/families/taxonomy.ts",
    ]
  }
  if (normalized.startsWith("/docs/")) {
    const rest = normalized.slice("/docs/".length)
    return [
      `docs/${rest}.mdx`,
      `docs/${rest}.md`,
      `docs/${rest}/index.mdx`,
      `docs/${rest}/index.md`,
      "apps/docs/src/routes/docs.tsx",
    ]
  }
  if (normalized.startsWith("/playgrounds/")) {
    const slug = normalized.slice("/playgrounds/".length)
    const implPaths = isPlaygroundSlug(slug)
      ? PLAYGROUND_CATALOG_BY_SLUG[slug].sourcePaths
      : []
    return [
      ...implPaths,
      "apps/docs/src/playgrounds/playground-catalog.ts",
      "apps/docs/src/routes/playgrounds.$slug.tsx",
    ]
  }
  return []
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
}

export function buildSitemapXml(
  routes: readonly string[],
  options: BuildSitemapOptions = {},
): string {
  const siteUrl = options.siteUrl ?? SITE_CONFIG.siteUrl
  const uniquePaths = new Set<string>()
  for (const route of routes) {
    if (isPublicSitemapRoute(route)) {
      uniquePaths.add(normalizePathname(route))
    }
  }

  const sortedPaths = [...uniquePaths].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  )

  const fileLastmodMap =
    options.lastmodByRoute === undefined && options.cwd
      ? resolveGitLastmodMap({ cwd: options.cwd, execGit: options.execGit })
      : null

  const dirLastmodMap = new Map<string, string>()
  if (fileLastmodMap && fileLastmodMap.size > 0) {
    for (const [filePath, iso] of fileLastmodMap) {
      let slashIndex = filePath.lastIndexOf("/")
      while (slashIndex > 0) {
        const dirPath = filePath.slice(0, slashIndex)
        const latest = pickLatestIsoTimestamp(dirLastmodMap.get(dirPath), iso)
        if (latest) {
          dirLastmodMap.set(dirPath, latest)
        }
        slashIndex = filePath.lastIndexOf("/", slashIndex - 1)
      }
    }
  }

  const urlBlocks = sortedPaths.map((pathname) => {
    const loc = escapeXml(canonicalUrl(pathname, siteUrl))
    let lastmod = options.lastmodByRoute?.get(pathname)

    if (!lastmod && fileLastmodMap && fileLastmodMap.size > 0) {
      for (const candidate of routeToCandidateSourcePaths(pathname)) {
        const normalizedCandidate = candidate.replace(/\/+$/, "")
        lastmod = pickLatestIsoTimestamp(
          lastmod,
          fileLastmodMap.get(normalizedCandidate),
        )
        lastmod = pickLatestIsoTimestamp(
          lastmod,
          dirLastmodMap.get(normalizedCandidate),
        )
      }
    }

    if (lastmod) {
      return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n  </url>`
    }
    return `  <url>\n    <loc>${loc}</loc>\n  </url>`
  })

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlBlocks,
    "</urlset>",
    "",
  ].join("\n")
}

export function buildRobotsTxt(
  siteConfig: Pick<SiteConfig, "siteEnv" | "siteUrl"> = SITE_CONFIG,
): string {
  if (!isIndexable(siteConfig)) {
    return "User-agent: *\nDisallow: /\n"
  }
  const normalizedSiteUrl = normalizeOrigin(siteConfig.siteUrl, "siteUrl")
  return `User-agent: *\nAllow: /\n\nSitemap: ${normalizedSiteUrl}/sitemap.xml\n`
}
