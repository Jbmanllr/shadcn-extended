import type { IncomingMessage } from "node:http"

export async function handleDevAssetRequest(
  req: IncomingMessage,
  next: (error?: unknown) => void,
  serve: (pathname: string, method: "GET" | "HEAD") => Promise<void>,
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
    await serve(pathname, method)
  } catch (error) {
    next(error)
  }
}
