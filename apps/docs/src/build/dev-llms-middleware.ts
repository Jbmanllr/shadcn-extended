import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin, ViteDevServer } from "vite"

import { recipes, recipeHref } from "../lib/catalog/recipes.ts"
import { renderRecipeIndex, renderRecipeMarkdown } from "./recipe-markdown.ts"
import { resolveSiteConfig, type SiteConfig } from "../lib/site-config.ts"
import {
  findDocPageByMarkdownPath,
  type LlmsSourceLike,
  renderLlmsFullTxt,
  renderLlmsIndexTxt,
  renderSingleDocPageMarkdown,
} from "./emit-llms.ts"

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
    pathname === "/recipes.md" ||
    ((pathname.startsWith("/docs/") || pathname.startsWith("/recipes/")) &&
      pathname.endsWith(".md"))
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
    const siteConfig = { ...resolveSiteConfig(), ...options.siteConfig }
    if (pathname === "/recipes.md") {
      res.statusCode = 200
      res.setHeader("Content-Type", "text/markdown; charset=utf-8")
      res.end(
        method === "HEAD" ? undefined : renderRecipeIndex(siteConfig.siteUrl),
      )
      return
    }
    if (pathname.startsWith("/recipes/")) {
      const recipe = recipes.find(
        (entry) => `${recipeHref(entry)}.md` === pathname,
      )
      res.statusCode = recipe ? 200 : 404
      res.setHeader("Content-Type", "text/markdown; charset=utf-8")
      res.end(
        method === "HEAD"
          ? undefined
          : recipe
            ? await renderRecipeMarkdown(recipe, siteConfig)
            : "Not Found",
      )
      return
    }
    if (!options.getSource) {
      next()
      return
    }

    const source = await options.getSource()

    if (pathname === "/llms.txt") {
      res.statusCode = 200
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.setHeader("Cache-Control", "no-cache")
      if (method === "HEAD") {
        res.end()
        return
      }
      const llmsTxt = renderLlmsIndexTxt({
        source,
        rootDir: options.rootDir,
        siteConfig,
      })
      res.end(llmsTxt)
      return
    }

    if (pathname === "/llms-full.txt") {
      res.statusCode = 200
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.setHeader("Cache-Control", "no-cache")
      if (method === "HEAD") {
        res.end()
        return
      }
      const llmsFullTxt = await renderLlmsFullTxt(source, siteConfig)
      res.end(llmsFullTxt)
      return
    }

    const matchingPage = findDocPageByMarkdownPath(source, pathname)
    if (!matchingPage && pathname !== "/docs.md") {
      res.statusCode = 404
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.end(method === "HEAD" ? undefined : "Not Found")
      return
    }

    res.statusCode = 200
    res.setHeader("Content-Type", "text/markdown; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache")
    if (method === "HEAD") {
      res.end()
      return
    }

    const markdown = matchingPage
      ? await renderSingleDocPageMarkdown(source, matchingPage)
      : renderLlmsIndexTxt({
          source,
          rootDir: options.rootDir,
          siteConfig,
        })
    res.end(markdown)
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
    name: "systheme-dev-llms",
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
