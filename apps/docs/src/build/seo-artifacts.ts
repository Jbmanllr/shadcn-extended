import fsPromises from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"

import type { Plugin } from "vite"

import {
  getDefaultOgGenerator,
  type OgCardSpec,
  type OgGenerator,
  resolveOgSpecForPathname,
} from "../lib/seo/og-image.ts"
import { normalizePathname, parseOgImagePath } from "../lib/seo/seo.ts"
import {
  buildRobotsTxt,
  buildSitemapXml,
  isPublicSitemapRoute,
} from "../lib/seo/sitemap-robots.ts"
import { resolveSiteConfig, type SiteConfig } from "../lib/site-config.ts"
import {
  createDevArtifactPlugin,
  removeDataSidecars,
  serveDevArtifactRequest,
  type DevArtifactResolution,
  type StaticArtifactDomain,
} from "./build-artifacts.ts"
import { getPublicPrerenderRoutes } from "./docs-routes.ts"

export interface DiscoveredHtmlRoute {
  readonly pathname: string
  readonly title?: string | undefined
  readonly description?: string | undefined
}

export interface SeoArtifactRequestOptions {
  readonly siteConfig?: Pick<SiteConfig, "siteEnv" | "siteUrl"> | undefined
  readonly ogGenerator?: OgGenerator | undefined
  readonly getRoutes?: (() => readonly string[]) | undefined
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

async function discoverBuiltHtmlRoutes(
  clientDir: string,
): Promise<readonly DiscoveredHtmlRoute[]> {
  const routes = new Map<string, DiscoveredHtmlRoute>()
  await walkHtmlRoutes(clientDir, clientDir, routes)
  return [...routes.values()].sort((a, b) =>
    a.pathname < b.pathname ? -1 : a.pathname > b.pathname ? 1 : 0,
  )
}

function resolveSeoArtifactRequest(
  pathname: string,
  options: SeoArtifactRequestOptions = {},
): DevArtifactResolution {
  const getRoutes = options.getRoutes ?? getPublicPrerenderRoutes
  const siteConfig = options.siteConfig ?? resolveSiteConfig()

  if (pathname === "/robots.txt") {
    return {
      kind: "ok",
      contentType: "text/plain; charset=utf-8",
      renderBody: () => buildRobotsTxt(siteConfig),
    }
  }

  if (pathname === "/sitemap.xml") {
    return {
      kind: "ok",
      contentType: "application/xml; charset=utf-8",
      renderBody: () => {
        const routes = getRoutes()
        return buildSitemapXml(routes, { siteUrl: siteConfig.siteUrl })
      },
    }
  }

  if (pathname.startsWith("/og/") && pathname.endsWith(".png")) {
    const targetRoute = parseOgImagePath(pathname)
    if (targetRoute === null) {
      return { kind: "not-found" }
    }
    const publicRoutes = new Set(getRoutes().map(normalizePathname))
    if (!publicRoutes.has(targetRoute)) {
      return { kind: "not-found" }
    }
    const ogGenerator = options.ogGenerator ?? getDefaultOgGenerator()
    return {
      kind: "ok",
      contentType: "image/png",
      renderBody: async () => {
        const spec = resolveOgSpecForPathname(targetRoute)
        const generated = await ogGenerator.renderCard(spec)
        return generated.buffer
      },
    }
  }

  return { kind: "pass" }
}

async function emitSeoStatic(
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

  await removeDataSidecars(path.join(clientDir, "og"), ".png.data")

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

export const seoArtifacts = {
  resolveRequest: resolveSeoArtifactRequest,
  emitStatic: emitSeoStatic,
} satisfies StaticArtifactDomain<
  SeoArtifactRequestOptions,
  EmitSeoArtifactsOptions,
  EmitSeoArtifactsResult
>

export function handleDevSeoRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void,
  options: SeoArtifactRequestOptions = {},
): Promise<void> {
  return serveDevArtifactRequest(req, res, next, (pathname) =>
    seoArtifacts.resolveRequest(pathname, options),
  )
}

export function devSeoMiddleware(
  options: SeoArtifactRequestOptions = {},
): Plugin {
  return createDevArtifactPlugin(
    "shadcn-extended-dev-seo",
    () => (pathname) => seoArtifacts.resolveRequest(pathname, options),
  )
}
