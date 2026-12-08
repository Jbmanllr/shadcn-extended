import { ArrowRightIcon } from "lucide-react"
import { Link } from "react-router"

import { Badge } from "@/components/ui/badge"

import type { Route } from "./+types/families.index"
import { ShowcaseShell } from "../components/showcase-shell"
import { FAMILY_ORDER } from "../families/taxonomy"
import {
  ALL_FAMILY_SUMMARIES,
  UNIFIED_COUNTS,
} from "../families/unified-catalog"
import { buildPageMeta } from "../lib/seo"

const MAX_PREVIEW_CHIPS = 8

export function meta({
  loaderData: _loaderData,
}: Partial<Route.MetaArgs> = {}) {
  return buildPageMeta({
    title: "Component Families — shadcn-extended",
    description: `Browse all ${UNIFIED_COUNTS.total} Base UI components (${UNIFIED_COUNTS.extended} extended + ${UNIFIED_COUNTS.stock} stock shadcn/ui) across ${FAMILY_ORDER.length} unified interactive showcase families.`,
    pathname: "/families",
    pageType: "components",
    numberOfItems: FAMILY_ORDER.length,
    breadcrumbs: [
      { name: "Home", pathname: "/" },
      { name: "Families", pathname: "/families" },
    ],
  })
}

export default function FamiliesIndexPage() {
  return (
    <ShowcaseShell
      activeNav="families"
      className="bg-muted/40 dark:bg-background"
      mainClassName="px-3 py-5 sm:px-6 sm:py-7"
    >
      <section
        aria-labelledby="families-heading"
        className="mx-auto max-w-[1280px] rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Unified Component Taxonomy
            </p>
            <h1
              id="families-heading"
              className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Component Families
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              All {UNIFIED_COUNTS.total} Base UI components—
              {UNIFIED_COUNTS.extended} adaptive{" "}
              <code className="font-mono text-xs text-foreground">
                shadcn-extended
              </code>{" "}
              components and {UNIFIED_COUNTS.stock} stock{" "}
              <code className="font-mono text-xs text-foreground">
                shadcn/ui
              </code>{" "}
              primitives—organized into {FAMILY_ORDER.length} live showcase
              families with multi-style switching.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{UNIFIED_COUNTS.extended} Extended</Badge>
            <Badge variant="secondary">{UNIFIED_COUNTS.stock} Stock</Badge>
            <Badge variant="outline">{UNIFIED_COUNTS.total} Total</Badge>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ALL_FAMILY_SUMMARIES.map((summary) => {
            const previewItems = summary.items.slice(0, MAX_PREVIEW_CHIPS)
            const remainingCount = summary.items.length - previewItems.length

            return (
              <article
                key={summary.meta.slug}
                data-family-overview-card={summary.meta.slug}
                className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-border bg-background p-5 shadow-2xs transition-colors hover:border-ring/50"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold tracking-tight text-foreground">
                        {summary.meta.label}
                      </h2>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        /families/{summary.meta.slug}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-medium text-foreground/80">
                      {summary.total}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {summary.extendedCount > 0 && (
                      <Badge variant="default" className="text-[10px]">
                        {summary.extendedCount} Extended
                      </Badge>
                    )}
                    <Badge variant="secondary" className="text-[10px]">
                      {summary.stockCount} Stock
                    </Badge>
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {summary.meta.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {previewItems.map((item) => (
                      <span
                        key={item.name}
                        className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-foreground/80"
                      >
                        {item.name}
                      </span>
                    ))}
                    {remainingCount > 0 && (
                      <span className="rounded-md border border-dashed border-border px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                        +{remainingCount} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="border-t border-border pt-3">
                  <Link
                    to={`/families/${summary.meta.slug}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-xs transition-[transform,background-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/90"
                  >
                    <span>Explore {summary.meta.label}</span>
                    <ArrowRightIcon aria-hidden="true" className="size-3.5" />
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </ShowcaseShell>
  )
}
