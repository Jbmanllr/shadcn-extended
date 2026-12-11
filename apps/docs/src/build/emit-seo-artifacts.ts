import fsPromises from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  getDefaultOgGenerator,
  type OgCardSpec,
  type OgGenerator,
  resolveOgSpecForPathname,
} from "../lib/seo/og-image.ts"
import { normalizePathname } from "../lib/seo/seo.ts"
import {
  buildRobotsTxt,
  buildSitemapXml,
  isPublicSitemapRoute,
} from "../lib/seo/sitemap-robots.ts"
import { resolveSiteConfig, type SiteConfig } from "../lib/site-config.ts"

export interface DiscoveredHtmlRoute {
  readonly pathname: string
  readonly title?: string | undefined
  readonly description?: string | undefined
}

export interface EmitSeoArtifactsOptions {
  readonly buildDirectory: string
  readonly rootDir?: string | undefined
  readonly siteConfig?: Pick<SiteConfig, "siteEnv" | "siteUrl"> | undefined
  readonly ogGenerator?: OgGenerator | undefined
}

export interface EmitSeoArtifactsResult {
  readonly routes: readonly string[]
  readonly ogFiles: readonly string[]
  readonly totalOgBytes: number
  readonly sitemapPath: string
  readonly robotsPath: string
}

const SKIP_CLIENT_DIRS = new Set(["assets", "r", "og", "api", "preview", "404"])

const DEFAULT_ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
)

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
}

function extractHtmlFallbackMeta(html: string): {
  readonly title?: string | undefined
  readonly description?: string | undefined
} {
  const titleMatch = /<title>([^<]+)<\/title>/i.exec(html)
  const descMatch =
    /<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(
      html,
    ) ??
    /<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i.exec(
      html,
    )

  return {
    title: titleMatch?.[1]
      ? decodeBasicHtmlEntities(titleMatch[1].trim())
      : undefined,
    description: descMatch?.[1]
      ? decodeBasicHtmlEntities(descMatch[1].trim())
      : undefined,
  }
}

function htmlRelPathToRoutePath(relPosixPath: string): string | null {
  if (relPosixPath === "index.html") {
    return "/"
  }
  if (relPosixPath.endsWith("/index.html")) {
    const dir = relPosixPath.slice(0, -"/index.html".length)
    return normalizePathname(`/${dir}`)
  }
  if (relPosixPath.endsWith(".html")) {
    const base = relPosixPath.slice(0, -".html".length)
    return normalizePathname(`/${base}`)
  }
  return null
}

async function walkHtmlRoutes(
  rootClientDir: string,
  currentDir: string,
  routes: Map<string, DiscoveredHtmlRoute>,
): Promise<void> {
  const entries = await fsPromises.readdir(currentDir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name)
    const relPath = path.relative(rootClientDir, fullPath)
    const relPosix = relPath.split(path.sep).join("/")

    if (entry.isDirectory()) {
      const topSegment = relPosix.split("/")[0] ?? ""
      if (SKIP_CLIENT_DIRS.has(topSegment)) {
        continue
      }
      await walkHtmlRoutes(rootClientDir, fullPath, routes)
      continue
    }

    if (!entry.isFile() || !entry.name.endsWith(".html")) {
      continue
    }

    const routePath = htmlRelPathToRoutePath(relPosix)
    if (!routePath || !isPublicSitemapRoute(routePath)) {
      continue
    }

    if (!routes.has(routePath)) {
      const html = await fsPromises.readFile(fullPath, "utf8")
      const fallback = extractHtmlFallbackMeta(html)
      routes.set(routePath, {
        pathname: routePath,
        title: fallback.title,
        description: fallback.description,
      })
    }
  }
}

export async function discoverBuiltHtmlRoutes(
  clientDir: string,
): Promise<readonly DiscoveredHtmlRoute[]> {
  const routes = new Map<string, DiscoveredHtmlRoute>()
  await walkHtmlRoutes(clientDir, clientDir, routes)
  return [...routes.values()].sort((a, b) =>
    a.pathname < b.pathname ? -1 : a.pathname > b.pathname ? 1 : 0,
  )
}

async function removePngDataSidecars(dir: string): Promise<void> {
  let entries: import("node:fs").Dirent[]
  try {
    entries = await fsPromises.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await removePngDataSidecars(fullPath)
      continue
    }
    if (entry.isFile() && entry.name.endsWith(".png.data")) {
      await fsPromises.rm(fullPath, { force: true })
    }
  }
}

export async function emitSeoArtifacts(
  options: EmitSeoArtifactsOptions,
): Promise<EmitSeoArtifactsResult> {
  const clientDir = path.join(options.buildDirectory, "client")
  const siteConfig = options.siteConfig ?? resolveSiteConfig()
  const rootDir = options.rootDir ?? DEFAULT_ROOT_DIR
  const ogGenerator = options.ogGenerator ?? getDefaultOgGenerator()

  const discovered = await discoverBuiltHtmlRoutes(clientDir)
  const routePaths = discovered.map((entry) => entry.pathname)

  const ogSpecs: OgCardSpec[] = discovered.map((route) =>
    resolveOgSpecForPathname(route.pathname, {
      title: route.title,
      description: route.description,
    }),
  )

  const ogBatch = await ogGenerator.generateBatch(ogSpecs)
  const ogFiles: string[] = []

  for (const item of ogBatch.items) {
    const targetPath = path.join(clientDir, item.ogPath.slice(1))
    await fsPromises.mkdir(path.dirname(targetPath), { recursive: true })
    await fsPromises.writeFile(targetPath, item.buffer)
    ogFiles.push(targetPath)
  }

  await removePngDataSidecars(path.join(clientDir, "og"))

  const sitemapXml = buildSitemapXml(routePaths, {
    siteUrl: siteConfig.siteUrl,
    cwd: rootDir,
  })
  const sitemapPath = path.join(clientDir, "sitemap.xml")
  await fsPromises.writeFile(sitemapPath, sitemapXml, "utf8")

  const robotsTxt = buildRobotsTxt(siteConfig)
  const robotsPath = path.join(clientDir, "robots.txt")
  await fsPromises.writeFile(robotsPath, robotsTxt, "utf8")

  return {
    routes: routePaths,
    ogFiles,
    totalOgBytes: ogBatch.totalBytes,
    sitemapPath,
    robotsPath,
  }
}
