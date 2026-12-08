import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"
import { Suspense, useSyncExternalStore } from "react"
import { Link, useParams } from "react-router"

import { Badge } from "@/components/ui/badge"

import type { Route } from "./+types/families.$family"
import { NotFoundApp } from "../components/not-found-app"
import { ShowcaseShell } from "../components/showcase-shell"
import {
  FamilyPackageManagerControl,
  FamilyShowcaseProvider,
} from "../families/family-section"
import { FAMILY_PAGE_REGISTRY } from "../families/registry"
import { getAdjacentFamilies, isFamilySlug } from "../families/taxonomy"
import { getFamilySummary } from "../families/unified-catalog"
import {
  formatUnifiedAddCommand,
  type PackageManager,
} from "../lib/cli-command"
import { buildPageMeta } from "../lib/seo"
import {
  normalizePackageManager,
  PM_STORAGE_KEY,
} from "../lib/style-preference"

const pmListeners = new Set<() => void>()

function getPackageManagerSnapshot(): PackageManager {
  if (typeof window === "undefined") {
    return "pnpm"
  }
  try {
    return (
      normalizePackageManager(window.localStorage.getItem(PM_STORAGE_KEY)) ??
      "pnpm"
    )
  } catch {
    return "pnpm"
  }
}

function getServerPackageManagerSnapshot(): PackageManager {
  return "pnpm"
}

function subscribePackageManager(listener: () => void): () => void {
  pmListeners.add(listener)
  if (typeof window === "undefined") {
    return () => {
      pmListeners.delete(listener)
    }
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === PM_STORAGE_KEY) {
      listener()
    }
  }
  window.addEventListener("storage", handleStorage)
  return () => {
    pmListeners.delete(listener)
    window.removeEventListener("storage", handleStorage)
  }
}

function setPackageManagerPreference(nextPm: PackageManager): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PM_STORAGE_KEY, nextPm)
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
  for (const listener of pmListeners) {
    listener()
  }
}

export function meta({ params }: Route.MetaArgs) {
  const rawFamily = params.family
  if (!isFamilySlug(rawFamily)) {
    return buildPageMeta({
      title: "Family not found — shadcn-extended",
      description: "The requested component family does not exist.",
      pathname: `/families/${rawFamily ?? ""}`,
      pageType: "notFound",
      noindex: true,
    })
  }

  const summary = getFamilySummary(rawFamily)
  return buildPageMeta({
    title: `${summary.meta.label} — Component Families — shadcn-extended`,
    description: summary.meta.description,
    pathname: `/families/${summary.meta.slug}`,
    pageType: "components",
    numberOfItems: summary.total,
    breadcrumbs: [
      { name: "Home", pathname: "/" },
      { name: "Families", pathname: "/families" },
      { name: summary.meta.label, pathname: `/families/${summary.meta.slug}` },
    ],
  })
}

function FamilyPageLoadingFallback({ label }: { readonly label: string }) {
  return (
    <div
      aria-busy="true"
      aria-label={`Loading ${label} showcase`}
      className="flex min-h-64 w-full items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-6 text-xs text-muted-foreground"
    >
      Loading {label} showcase…
    </div>
  )
}

export default function FamilyDetailPage() {
  const { family } = useParams()
  const activePm = useSyncExternalStore(
    subscribePackageManager,
    getPackageManagerSnapshot,
    getServerPackageManagerSnapshot,
  )

  if (!isFamilySlug(family)) {
    return <NotFoundApp />
  }

  const summary = getFamilySummary(family)
  const adjacent = getAdjacentFamilies(family)
  const FamilyPage = FAMILY_PAGE_REGISTRY[family]

  return (
    <ShowcaseShell
      activeNav="families"
      className="bg-muted/40 dark:bg-background"
      mainClassName="px-3 py-5 sm:px-6 sm:py-7"
    >
      <FamilyShowcaseProvider
        pm={activePm}
        setPm={setPackageManagerPreference}
        formatCliCommand={formatUnifiedAddCommand}
      >
        <div
          data-family-page={summary.meta.slug}
          className="mx-auto flex max-w-[1280px] min-w-0 flex-col gap-6 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6"
        >
          <div className="flex flex-col gap-4 border-b border-border pb-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                to="/families"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground shadow-2xs transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <ArrowLeftIcon aria-hidden="true" className="size-3.5" />
                <span>All Families</span>
              </Link>

              <div className="flex flex-wrap items-center gap-2">
                {summary.extendedCount > 0 && (
                  <Badge variant="default">
                    {summary.extendedCount} Extended
                  </Badge>
                )}
                <Badge variant="secondary">{summary.stockCount} Stock</Badge>
                <FamilyPackageManagerControl />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                Family Showcase · {summary.total} Components
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {summary.meta.label}
              </h1>
              <p className="max-w-3xl text-sm text-muted-foreground">
                {summary.meta.description}
              </p>
            </div>

            <nav
              aria-label={`${summary.meta.label} components`}
              className="flex flex-wrap items-center gap-1.5"
            >
              {summary.items.map((item) => (
                <a
                  key={item.name}
                  href={`#${item.name}`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 font-mono text-[11px] font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <span
                    aria-hidden="true"
                    className={
                      item.source === "extended"
                        ? "size-1.5 rounded-full bg-primary"
                        : "size-1.5 rounded-full bg-muted-foreground/60"
                    }
                  />
                  <span>{item.name}</span>
                </a>
              ))}
            </nav>
          </div>

          <Suspense
            fallback={<FamilyPageLoadingFallback label={summary.meta.label} />}
          >
            <FamilyPage />
          </Suspense>

          <nav
            aria-label="Adjacent component families"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5"
          >
            {adjacent.prev ? (
              <Link
                to={`/families/${adjacent.prev.slug}`}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground shadow-2xs transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <ArrowLeftIcon aria-hidden="true" className="size-3.5" />
                <span>{adjacent.prev.label}</span>
              </Link>
            ) : (
              <span />
            )}

            {adjacent.next ? (
              <Link
                to={`/families/${adjacent.next.slug}`}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground shadow-2xs transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <span>{adjacent.next.label}</span>
                <ArrowRightIcon aria-hidden="true" className="size-3.5" />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </div>
      </FamilyShowcaseProvider>
    </ShowcaseShell>
  )
}
