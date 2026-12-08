import { ArrowLeftIcon } from "lucide-react"
import { lazy, Suspense, useEffect } from "react"
import { Link, useNavigate, useParams } from "react-router"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

import type { Route } from "./+types/playgrounds.$slug"
import { NotFoundApp } from "../components/not-found-app"
import { ShowcaseShell } from "../components/showcase-shell"
import { StyleSwitcher } from "../components/style-switcher"
import { ThemeToggle } from "../components/theme-toggle"
import { buildPageMeta } from "../lib/seo"
import {
  applyStyleAttributesToDocument,
  getActiveStyleSnapshot,
  resolveDocsScope,
} from "../lib/style-preference"

const NavbarPlayground = lazy(() =>
  import("../playgrounds/navbar-playground").then((mod) => ({
    default: mod.NavbarPlayground,
  })),
)

const TimePickersPlayground = lazy(() =>
  import("../playgrounds/time-pickers-playground").then((mod) => ({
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

export const PLAYGROUND_SLUGS = [
  "navbar",
  "time-pickers",
  "faceted-filter",
  "resolution-cascade",
] as const

export type PlaygroundSlug = (typeof PLAYGROUND_SLUGS)[number]

interface PlaygroundRouteMeta {
  readonly slug: PlaygroundSlug
  readonly name: string
  readonly title: string
  readonly description: string
}

export const PLAYGROUND_ROUTE_META: Readonly<
  Record<PlaygroundSlug, PlaygroundRouteMeta>
> = {
  navbar: {
    slug: "navbar",
    name: "Navbar Playground",
    title: "Navbar Playground — shadcn-extended",
    description:
      "Fullscreen 4-edge Navbar workbench covering all 4 Edge Directions, 6 presets, Navigation Rails, virtual-keyboard behavior, and 14 canonical scenarios.",
  },
  "time-pickers": {
    slug: "time-pickers",
    name: "Time Pickers & DateTime/DST Playground",
    title: "Time Pickers & DateTime/DST Playground — shadcn-extended",
    description:
      "Interactive workbench for VirtualKeyboardProvider OSK simulation, Wall Time, Time Views, Time Range, Sticky Duration, Overnight Window, and DST Disambiguation.",
  },
  "faceted-filter": {
    slug: "faceted-filter",
    name: "Faceted Filter Workbench",
    title: "Faceted Filter Workbench — shadcn-extended",
    description:
      "Interactive workbench for async remote pagination, 1,200-item virtualization, exact selection bounds, and immediate vs staged Selection Commit.",
  },
  "resolution-cascade": {
    slug: "resolution-cascade",
    name: "Resolution Cascade Workbench",
    title: "Resolution Cascade Workbench — shadcn-extended",
    description:
      "Interactive Breakpoint, Surface, Edge Direction, and Input Capability cascade configurator with a live compiled resolution output inspector.",
  },
}

export function isPlaygroundSlug(
  value: string | undefined,
): value is PlaygroundSlug {
  return value !== undefined && Object.hasOwn(PLAYGROUND_ROUTE_META, value)
}

export function meta({ params }: Route.MetaArgs) {
  const rawSlug = params.slug
  if (!isPlaygroundSlug(rawSlug)) {
    return buildPageMeta({
      title: "Playground not found — shadcn-extended",
      description: "The requested playground route does not exist.",
      pathname: `/playgrounds/${rawSlug ?? ""}`,
      pageType: "notFound",
      noindex: true,
    })
  }

  const entry = PLAYGROUND_ROUTE_META[rawSlug]
  return buildPageMeta({
    title: entry.title,
    description: entry.description,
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

export default function PlaygroundSlugPage() {
  const { slug } = useParams()
  const navigate = useNavigate()

  useEffect(() => {
    applyStyleAttributesToDocument(getActiveStyleSnapshot(), { scope: "root" })
    return () => {
      if (typeof window !== "undefined") {
        applyStyleAttributesToDocument(getActiveStyleSnapshot(), {
          scope: resolveDocsScope(window.location.pathname),
        })
      }
    }
  }, [slug])

  if (!isPlaygroundSlug(slug)) {
    return <NotFoundApp />
  }

  const handleBackToPlaygrounds = () => {
    void navigate("/playgrounds")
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
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<Link to="/playgrounds" />}
              >
                <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                Back to Playgrounds
              </Button>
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
