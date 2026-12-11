import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"

import {
  getDefaultOgGenerator,
  type OgGenerator,
  resolveOgSpecForPathname,
} from "../lib/seo/og-image.ts"
import { normalizePathname } from "../lib/seo/seo.ts"
import { buildRobotsTxt, buildSitemapXml } from "../lib/seo/sitemap-robots.ts"
import { resolveSiteConfig, type SiteConfig } from "../lib/site-config.ts"
import { getPublicPrerenderRoutes } from "./docs-routes.ts"

export interface DevSeoMiddlewareOptions {
  readonly siteConfig?: Pick<SiteConfig, "siteEnv" | "siteUrl"> | undefined
  readonly ogGenerator?: OgGenerator | undefined
  readonly getRoutes?: (() => readonly string[]) | undefined
}

function defaultDevRoutes(): readonly string[] {
  return getPublicPrerenderRoutes()
}

function ogRequestPathToRoutePath(pathname: string): string | null {
  if (!pathname.startsWith("/og/") || !pathname.endsWith(".png")) {
    return null
  }
  const inner = pathname.slice("/og/".length, -".png".length)
  if (inner.length === 0) {
    return null
  }
  if (inner === "index") {
    return "/"
  }
  return `/${inner}`
}

export async function handleDevSeoRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void,
  options: DevSeoMiddlewareOptions = {},
): Promise<void> {
  const method = (req.method ?? "GET").toUpperCase()
  if (method !== "GET" && method !== "HEAD") {
    next()
    return
  }

  let pathname: string
  try {
    pathname = new URL(req.url ?? "/", "http://localhost").pathname
  } catch {
    next()
    return
  }

  const siteConfig = options.siteConfig ?? resolveSiteConfig()

  if (pathname === "/robots.txt") {
    const body = buildRobotsTxt(siteConfig)
    res.statusCode = 200
    res.setHeader("Content-Type", "text/plain; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache")
    res.end(method === "HEAD" ? undefined : body)
    return
  }

  if (pathname === "/sitemap.xml") {
    const routes = options.getRoutes ? options.getRoutes() : defaultDevRoutes()
    const body = buildSitemapXml(routes, { siteUrl: siteConfig.siteUrl })
    res.statusCode = 200
    res.setHeader("Content-Type", "application/xml; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache")
    res.end(method === "HEAD" ? undefined : body)
    return
  }

  const targetRoute = ogRequestPathToRoutePath(pathname)
  if (targetRoute !== null) {
    const publicRoutes = new Set(
      (options.getRoutes ? options.getRoutes() : defaultDevRoutes()).map(
        normalizePathname,
      ),
    )
    const normalizedTarget = normalizePathname(targetRoute)
    if (!publicRoutes.has(normalizedTarget)) {
      res.statusCode = 404
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.setHeader("Cache-Control", "no-cache")
      res.end(method === "HEAD" ? undefined : "Not Found\n")
      return
    }
    try {
      const ogGenerator = options.ogGenerator ?? getDefaultOgGenerator()
      const spec = resolveOgSpecForPathname(normalizedTarget)
      const generated = await ogGenerator.renderCard(spec)
      res.statusCode = 200
      res.setHeader("Content-Type", "image/png")
      res.setHeader("Cache-Control", "no-cache")
      res.end(method === "HEAD" ? undefined : Buffer.from(generated.buffer))
      return
    } catch (error) {
      next(error)
      return
    }
  }

  next()
}

export function devSeoMiddleware(
  options: DevSeoMiddlewareOptions = {},
): Plugin {
  return {
    name: "systheme-dev-seo",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleDevSeoRequest(req, res, next, options)
      })
    },
  }
}
