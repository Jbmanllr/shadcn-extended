import { cn } from "cn"
import { ArrowLeftIcon } from "lucide-react"
import { lazy, Suspense, useSyncExternalStore } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"

import type { Route } from "./+types/playgrounds.$slug"
import { ComponentPreview } from "../components/component-preview"
import { NotFoundApp } from "../components/not-found-app"
import { ShowcaseShell } from "../components/showcase-shell"
import { StyleSwitcher } from "../components/style-switcher"
import { ThemeToggle } from "../components/theme-toggle"
import { formatRegistryTarget } from "../lib/cli-command"
import { defaultStudioPreset, isStudioPresetId } from "../lib/studio-presets"
import { buildPageMeta } from "../lib/seo/seo"
import {
  isPlaygroundSlug,
  PLAYGROUND_CATALOG_BY_SLUG,
} from "../playgrounds/playground-catalog"

const AdaptiveBuilderPlayground = lazy(() =>
  import("../playgrounds/adaptive-builder-playground").then((mod) => ({
    default: mod.AdaptiveBuilderPlayground,
  })),
)

const NavbarPlayground = lazy(() =>
  import("../playgrounds/navbar-playground").then((mod) => ({
    default: mod.NavbarPlayground,
  })),
)

const TimePickersPlayground = lazy(() =>
  import("../playgrounds/time-pickers/time-pickers-playground").then((mod) => ({
    default: mod.TimePickersPlayground,
  })),
)

const FacetedFilterShowcase = lazy(() =>
  import("../playgrounds/faceted-filter-showcase").then((mod) => ({
    default: mod.FacetedFilterShowcase,
  })),
)

const ResolutionCascadePlayground = lazy(() =>
  import("../playgrounds/resolution-cascade-playground").then((mod) => ({
    default: mod.ResolutionCascadePlayground,
  })),
)

export function meta({ params }: Route.MetaArgs) {
  const rawSlug = params.slug
  if (!isPlaygroundSlug(rawSlug)) {
    return buildPageMeta({
      title: "Playground not found — Systheme",
      description: "The requested playground route does not exist.",
      pathname: `/playgrounds/${rawSlug ?? ""}`,
      pageType: "notFound",
      noindex: true,
    })
  }

  const entry = PLAYGROUND_CATALOG_BY_SLUG[rawSlug]
  return buildPageMeta({
    title: entry.pageTitle,
    description: entry.metaDescription,
    pathname: `/playgrounds/${entry.slug}`,
    pageType: "playground",
    breadcrumbs: [
      { name: "Home", pathname: "/" },
      { name: "Playgrounds", pathname: "/playgrounds" },
      { name: entry.name, pathname: `/playgrounds/${entry.slug}` },
    ],
  })
}

function PlaygroundLoadingFallback() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading playground"
      className="flex min-h-72 w-full items-center justify-center p-6 text-xs text-muted-foreground"
    >
      Loading playground…
    </div>
  )
}

// The prerendered page has no query string. Read the actual link after hydration.
const subscribe = () => () => {}

export default function PlaygroundSlugPage() {
  const [params] = useSearchParams()
  const requested = useSyncExternalStore(
    subscribe,
    () => params.get("preset"),
    () => null,
  )
  const { slug } = useParams()
  const navigate = useNavigate()

  if (!isPlaygroundSlug(slug)) {
    return <NotFoundApp />
  }

  const handleBackToPlaygrounds = () => {
    void navigate("/playgrounds")
  }

  if (slug === "adaptive") {
    const preset =
      requested !== null && isStudioPresetId(requested)
        ? requested
        : defaultStudioPreset
    return (
      <ShowcaseShell activeNav="playgrounds">
        <Suspense fallback={<PlaygroundLoadingFallback />}>
          <AdaptiveBuilderPlayground
            key={requested}
            initialPresetId={preset}
            unavailablePreset={requested !== null && requested !== preset}
            formatRegistryTarget={formatRegistryTarget}
            onBackToShowcase={handleBackToPlaygrounds}
            backLabel="Back to Playgrounds"
            asMain={false}
            renderPreview={({ compact, config, onActiveBreakpointChange }) => (
              <ComponentPreview
                name="adaptive-builder"
                title="Adaptive Composer Live Preview"
                className="my-0"
                heightTier={compact ? "md" : "lg"}
                sessionNonce={config.sessionNonce}
                customPayload={config}
                onTelemetryChange={(telemetry) => {
                  onActiveBreakpointChange(telemetry.breakpoint)
                }}
              />
            )}
          />
        </Suspense>
      </ShowcaseShell>
    )
  }

  if (slug === "navbar") {
    return (
      <Suspense fallback={<PlaygroundLoadingFallback />}>
        <NavbarPlayground
          onBackToShowcase={handleBackToPlaygrounds}
          backLabel="Back to Playgrounds"
          dockToolbarSlot={
            <div
              data-testid="navbar-playground-style-controls"
              className="flex items-center gap-1.5"
            >
              <StyleSwitcher />
              <ThemeToggle />
            </div>
          }
        />
      </Suspense>
    )
  }

  if (slug === "time-pickers") {
    return (
      <ShowcaseShell activeNav="playgrounds">
        <Suspense fallback={<PlaygroundLoadingFallback />}>
          <TimePickersPlayground
            onBackToShowcase={handleBackToPlaygrounds}
            backLabel="Back to Playgrounds"
            asMain={false}
          />
        </Suspense>
      </ShowcaseShell>
    )
  }

  if (slug === "resolution-cascade") {
    return (
      <ShowcaseShell activeNav="playgrounds">
        <Suspense fallback={<PlaygroundLoadingFallback />}>
          <ResolutionCascadePlayground
            onBackToShowcase={handleBackToPlaygrounds}
            backLabel="Back to Playgrounds"
            asMain={false}
          />
        </Suspense>
      </ShowcaseShell>
    )
  }

  return (
    <ShowcaseShell activeNav="playgrounds">
      <div
        data-testid="faceted-filter-playground-root"
        className="min-h-dvh bg-background text-foreground"
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to="/playgrounds"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                )}
              >
                <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                Back to Playgrounds
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">Async Pagination</Badge>
                <Badge variant="outline">1,200-Item Virtualization</Badge>
                <Badge variant="secondary">Immediate &amp; Staged Commit</Badge>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Faceted Filter Workbench
              </h1>
              <p className="text-sm text-muted-foreground">
                Interactive workbench for async remote search, pagination,
                1,200-item flat and grouped virtualization, exact selection
                bounds, and immediate vs staged{" "}
                <strong>Selection Commit</strong>.
              </p>
            </div>
          </div>

          <section
            aria-labelledby="faceted-filter-workbench-heading"
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2
                id="faceted-filter-workbench-heading"
                className="text-lg font-semibold tracking-tight text-foreground"
              >
                Filter Lab Suites
              </h2>
              <h3 className="text-sm font-medium text-muted-foreground">
                Standalone Popover, Inline, Remote Async, Virtualized &amp;
                Staged Draft Demos
              </h3>
            </div>

            <Suspense fallback={<PlaygroundLoadingFallback />}>
              <FacetedFilterShowcase />
            </Suspense>
          </section>
        </div>
      </div>
    </ShowcaseShell>
  )
}
