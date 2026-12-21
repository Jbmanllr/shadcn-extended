import { useTheme } from "fumadocs-ui/provider/base"
import { RootProvider } from "fumadocs-ui/provider/react-router"
import { type ReactNode, useEffect, useRef, useState } from "react"
import {
  isRouteErrorResponse,
  Links,
  matchPath,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useNavigation,
} from "react-router"

import type { Route } from "./+types/root"
import "./app.css"
import { SiteSearchDialog } from "./components/site-search"
import {
  buildAntiFoucBootScript,
  initPreferences,
  isPreviewRoute,
  resolveThemeQueryPreference,
} from "./lib/preferences"

const ANTI_FOUC_BOOT_SCRIPT = buildAntiFoucBootScript()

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
        <Meta />
        {/* Emit the blocking anti-FOUC script during SSR only, after <Meta />
            so route JSON-LD <script> tags hydrate before it without matching
            an SSR-only <script>, and before <Links /> so theme attributes are
            applied before stylesheets paint. Client-side Layout renders (such
            as ErrorBoundary recovery) omit it so React 19 never logs a client
            <script> error. */}
        {typeof document === "undefined" ? (
          <script dangerouslySetInnerHTML={{ __html: ANTI_FOUC_BOOT_SCRIPT }} />
        ) : null}
        <Links />
      </head>
      <body className="min-h-screen bg-fd-background font-sans text-fd-foreground antialiased">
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

function DelayedLoadingMessage() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 200)
    return () => window.clearTimeout(timer)
  }, [])

  if (!visible) return null

  return (
    <div className="h-0.5 bg-primary motion-safe:animate-pulse">
      <span className="sr-only">Loading page</span>
    </div>
  )
}

function NavigationStatus() {
  const navigation = useNavigation()
  const { pathname } = useLocation()
  const changingPage =
    navigation.state === "loading" && navigation.location.pathname !== pathname

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-50"
    >
      {changingPage && <DelayedLoadingMessage />}
    </div>
  )
}

export default function App() {
  const { pathname, search, key } = useLocation()
  const previewRoute = isPreviewRoute(pathname)

  useEffect(() => {
    if (previewRoute) {
      return
    }
    initPreferences()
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
      <NavigationStatus />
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
      <p className="mt-3 max-w-full text-base wrap-anywhere text-muted-foreground">
        {message}
      </p>
      <a
        href="/"
        className="mt-6 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        Return home
      </a>
    </main>
  )
}
