import fsPromises from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import path from "node:path"
import type { Plugin, ViteDevServer } from "vite"

export type DevArtifactResolution =
  | { readonly kind: "pass" }
  | { readonly kind: "not-found" }
  | {
      readonly kind: "ok"
      readonly contentType: string
      readonly renderBody: () =>
        Promise<string | Uint8Array> | string | Uint8Array
    }

export type DevArtifactResolver = (
  pathname: string,
) => Promise<DevArtifactResolution> | DevArtifactResolution

export interface StaticArtifactDomain<
  TRequestOptions,
  TEmitOptions,
  TEmitResult,
> {
  readonly resolveRequest: (
    pathname: string,
    options?: TRequestOptions,
  ) => Promise<DevArtifactResolution> | DevArtifactResolution
  readonly emitStatic: (options: TEmitOptions) => Promise<TEmitResult>
}

export async function serveDevArtifactRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void,
  resolve: DevArtifactResolver,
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

  try {
    const resolution = await resolve(pathname)
    switch (resolution.kind) {
      case "pass":
        next()
        return
      case "not-found":
        res.statusCode = 404
        res.setHeader("Content-Type", "text/plain; charset=utf-8")
        res.setHeader("Cache-Control", "no-cache")
        res.end(method === "HEAD" ? undefined : "Not Found")
        return
      case "ok": {
        const body =
          method === "HEAD" ? undefined : await resolution.renderBody()
        res.statusCode = 200
        res.setHeader("Content-Type", resolution.contentType)
        res.setHeader("Cache-Control", "no-cache")
        if (body === undefined) {
          res.end()
        } else if (typeof body === "string") {
          res.end(body)
        } else {
          res.end(Buffer.from(body))
        }
        return
      }
      default: {
        const _exhaustive: never = resolution
        return _exhaustive
      }
    }
  } catch (error) {
    next(error)
  }
}

export function createDevArtifactPlugin(
  name: string,
  createResolver: (server: ViteDevServer) => DevArtifactResolver,
): Plugin {
  return {
    name,
    configureServer(server) {
      const resolve = createResolver(server)
      server.middlewares.use((req, res, next) => {
        void serveDevArtifactRequest(req, res, next, resolve)
      })
    },
  }
}

export async function removeDataSidecars(
  dir: string,
  suffix: ".png.data" | ".md.data",
): Promise<void> {
  let entries: import("node:fs").Dirent[]
  try {
    entries = await fsPromises.readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return
    throw error
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await removeDataSidecars(fullPath, suffix)
      continue
    }
    if (entry.isFile() && entry.name.endsWith(suffix)) {
      await fsPromises.rm(fullPath, { force: true })
    }
  }
}
