import { startTransition, StrictMode } from "react"
import { hydrateRoot } from "react-dom/client"
import { HydratedRouter } from "react-router/dom"

import { NotFoundApp } from "./components/not-found-app"

const isStatic404 = document.documentElement.hasAttribute("data-static-404")

async function preloadInitialDocsChunk() {
  const { pathname } = window.location
  if (pathname !== "/docs" && !pathname.startsWith("/docs/")) {
    return
  }
  const slugs = pathname
    .slice("/docs".length)
    .split("/")
    .map((segment) => decodeURIComponent(segment).trim())
    .filter((segment) => segment.length > 0)
  try {
    const { source } = await import("./lib/source")
    const page = source.getPage(slugs) as
      { readonly data?: { readonly preload?: () => Promise<void> } } | undefined
    await page?.data?.preload?.()
  } catch {
    // Allow React Router ErrorBoundary to handle invalid routes cleanly.
  }
}

async function main() {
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

void main()
