import { useTheme } from "fumadocs-ui/provider/base"
import { RootProvider } from "fumadocs-ui/provider/react-router"
import { type ReactNode, useEffect, useRef } from "react"
import {
  isRouteErrorResponse,
  Links,
  matchPath,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from "react-router"

import type { Route } from "./+types/root"
import "./app.css"
import { SiteSearchDialog } from "./components/site-search"
import { buildAntiFoucBootScript } from "./lib/boot-script"
import {
  applyDocsScopeToDocument,
  initStylePreference,
  isPreviewRoute,
  resolveThemeQueryPreference,
} from "./lib/style-preference"
import { LAZY_STYLE_STYLESHEET_URLS } from "./lib/style-stylesheets"

const ANTI_FOUC_BOOT_SCRIPT = buildAntiFoucBootScript(
  LAZY_STYLE_STYLESHEET_URLS,
)

// Disable Fumadocs' built-in window hotkey listener so SiteSearchDialog's
// IME- and editable-aware keyboard-shortcut-store is the single mod+k handler.
const DISABLED_FUMADOCS_HOTKEY = [{ key: () => false, display: "" }]

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <script dangerouslySetInnerHTML={{ __html: ANTI_FOUC_BOOT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

function ThemeQuerySync() {
  const { pathname, search, key } = useLocation()
  const { setTheme } = useTheme()
  const setThemeRef = useRef(setTheme)

  useEffect(() => {
    setThemeRef.current = setTheme
  }, [setTheme])

  useEffect(() => {
    const nextTheme = resolveThemeQueryPreference(
      pathname,
      search,
      typeof window !== "undefined" ? window.location : undefined,
    )
    if (nextTheme !== null) {
      setThemeRef.current(nextTheme)
    }
  }, [pathname, search, key])

  return null
}

export default function App() {
  const { pathname, search, key } = useLocation()
  const previewRoute = isPreviewRoute(pathname)

  useEffect(() => {
    applyDocsScopeToDocument(pathname)
  }, [pathname])

  useEffect(() => {
    if (previewRoute) {
      return
    }
    return initStylePreference({ stylesheetUrls: LAZY_STYLE_STYLESHEET_URLS })
  }, [previewRoute, pathname, search, key])

  if (previewRoute) {
    return <Outlet />
  }

  return (
    <RootProvider
      search={{
        // React Router prerenders /404/ and the static page owns its search.
        enabled: matchPath("/404", pathname) === null,
        SearchDialog: SiteSearchDialog,
        hotKey: DISABLED_FUMADOCS_HOTKEY,
      }}
    >
      <ThemeQuerySync />
      <Outlet />
    </RootProvider>
  )
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const status = isRouteErrorResponse(error) ? error.status : 500
  const message = isRouteErrorResponse(error)
    ? error.statusText || "Request failed"
    : error instanceof Error
      ? error.message
      : "Unexpected error"

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center px-6 py-16">
      <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
        HTTP {status}
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">
        Something went wrong
      </h1>
      <p className="mt-3 text-base text-muted-foreground">{message}</p>
      <a
        href="/"
        className="mt-6 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        Return home
      </a>
    </main>
  )
}
