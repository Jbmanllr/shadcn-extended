import { startTransition, StrictMode } from "react"
import { hydrateRoot } from "react-dom/client"
import { HydratedRouter } from "react-router/dom"

import { NotFoundApp } from "./components/not-found-app"

export function parseDocsPathnameSlugs(pathname: string): string[] | null {
  if (pathname !== "/docs" && !pathname.startsWith("/docs/")) {
    return null
  }
  try {
    return pathname
      .slice("/docs".length)
      .split("/")
      .map((segment) => decodeURIComponent(segment).trim())
      .filter((segment) => segment.length > 0)
  } catch {
    return null
  }
}

export async function preloadInitialDocsChunk(
  pathname: string = typeof window !== "undefined"
    ? window.location.pathname
    : "",
): Promise<void> {
  try {
    const slugs = parseDocsPathnameSlugs(pathname)
    if (!slugs) {
      return
    }
    const { source } = await import("./lib/source")
    const page = source.getPage(slugs) as
      { readonly data?: { readonly preload?: () => Promise<void> } } | undefined
    await page?.data?.preload?.()
  } catch {
    // Allow React Router ErrorBoundary to handle malformed URLs or invalid routes cleanly.
  }
}

async function main() {
  const isStatic404 = document.documentElement.hasAttribute("data-static-404")
  if (isStatic404) {
    const static404Root = document.getElementById("static-404-root")
    if (static404Root) {
      startTransition(() => {
        hydrateRoot(
          static404Root,
          <StrictMode>
            <NotFoundApp />
          </StrictMode>,
        )
      })
      return
    }
  }

  await preloadInitialDocsChunk()

  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <HydratedRouter />
      </StrictMode>,
    )
  })
}

if (typeof document !== "undefined") {
  void main()
}
