import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin, ViteDevServer } from "vite"

import { resolveSiteConfig, type SiteConfig } from "../lib/site-config.ts"
import { type LlmsSourceLike, renderLlmsBundle } from "./emit-llms.ts"

export interface DevLlmsMiddlewareOptions {
  readonly rootDir?: string | undefined
  readonly siteConfig?: Pick<SiteConfig, "siteUrl"> | undefined
  readonly getSource?: (() => Promise<LlmsSourceLike>) | undefined
}

function isHandledLlmsPath(pathname: string): boolean {
  return (
    pathname === "/llms.txt" ||
    pathname === "/llms-full.txt" ||
    pathname === "/docs.md" ||
    (pathname.startsWith("/docs/") && pathname.endsWith(".md"))
  )
}

export async function handleDevLlmsRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void,
  options: DevLlmsMiddlewareOptions = {},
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

  if (!isHandledLlmsPath(pathname)) {
    next()
    return
  }

  try {
    if (!options.getSource) {
      next()
      return
    }

    const source = await options.getSource()
    const siteConfig = options.siteConfig ?? resolveSiteConfig()
    const bundle = await renderLlmsBundle({
      source,
      rootDir: options.rootDir,
      siteConfig,
    })

    if (pathname === "/llms.txt") {
      res.statusCode = 200
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.setHeader("Cache-Control", "no-cache")
      res.end(method === "HEAD" ? undefined : bundle.llmsTxt)
      return
    }

    if (pathname === "/llms-full.txt") {
      res.statusCode = 200
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.setHeader("Cache-Control", "no-cache")
      res.end(method === "HEAD" ? undefined : bundle.llmsFullTxt)
      return
    }

    const markdown = bundle.markdownByPath.get(pathname)
    if (markdown === undefined) {
      res.statusCode = 404
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.end(method === "HEAD" ? undefined : "Not Found")
      return
    }

    res.statusCode = 200
    res.setHeader("Content-Type", "text/markdown; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache")
    res.end(method === "HEAD" ? undefined : markdown)
  } catch (error) {
    next(error)
  }
}

export function devLlmsMiddleware(
  options: DevLlmsMiddlewareOptions = {},
): Plugin {
  let devServer: ViteDevServer | undefined

  const getSource =
    options.getSource ??
    (async () => {
      if (!devServer) {
        throw new Error("Vite dev server is not initialized.")
      }
      const mod = (await devServer.ssrLoadModule("/src/lib/source.ts")) as {
        readonly source: LlmsSourceLike
      }
      return mod.source
    })

  return {
    name: "shadcn-extended-dev-llms",
    configureServer(server) {
      devServer = server
      server.middlewares.use((req, res, next) => {
        void handleDevLlmsRequest(req, res, next, {
          ...options,
          getSource,
        })
      })
    },
  }
}
